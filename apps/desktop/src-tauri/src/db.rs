//! Local SQLite storage. Amounts are decimal strings, never REAL. No secrets are stored here.
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// Each entry moves the schema up one version. Append only; never edit a released entry.
const MIGRATIONS: &[&str] = &["
CREATE TABLE workspace (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  role       TEXT NOT NULL CHECK (role IN ('founder','owner','investor')),
  currency   TEXT NOT NULL CHECK (currency IN ('INR','USD')),
  is_sample  INTEGER NOT NULL DEFAULT 0,
  body       TEXT NOT NULL CHECK (json_valid(body)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE setting (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE payment_record (
  workspace_id TEXT NOT NULL REFERENCES workspace(id) ON DELETE CASCADE,
  provider     TEXT NOT NULL,
  id           TEXT NOT NULL,
  kind         TEXT NOT NULL,
  amount       TEXT NOT NULL,
  fee          TEXT NOT NULL,
  currency     TEXT NOT NULL,
  date         TEXT NOT NULL,
  PRIMARY KEY (workspace_id, provider, id)
);
CREATE TABLE sync_state (
  workspace_id TEXT NOT NULL REFERENCES workspace(id) ON DELETE CASCADE,
  provider     TEXT NOT NULL,
  state        TEXT NOT NULL,
  PRIMARY KEY (workspace_id, provider)
);
", "
-- Any currency, not only rupees and dollars. SQLite can only change a rule by rebuilding the table.
CREATE TABLE workspace_new (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  role       TEXT NOT NULL CHECK (role IN ('founder','owner','investor')),
  currency   TEXT NOT NULL CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  is_sample  INTEGER NOT NULL DEFAULT 0,
  body       TEXT NOT NULL CHECK (json_valid(body)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO workspace_new SELECT id,name,role,currency,is_sample,body,created_at,updated_at FROM workspace ORDER BY rowid;
DROP TABLE workspace;
ALTER TABLE workspace_new RENAME TO workspace;
"];

#[derive(Serialize, Deserialize, Debug, PartialEq, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Workspace {
    pub id: String,
    pub name: String,
    pub role: String,
    pub currency: String,
    pub is_sample: bool,
    pub body: String,
}

#[derive(Serialize, Deserialize, Debug, PartialEq, Clone)]
pub struct Payment {
    pub provider: String,
    pub id: String,
    pub kind: String,
    pub amount: String,
    pub fee: String,
    pub currency: String,
    pub date: String,
}

pub struct Db(Connection);
type Res<T> = Result<T, String>;
fn e(err: impl std::fmt::Display) -> String {
    format!("Local database error: {err}")
}

impl Db {
    pub fn open(path: &Path) -> Res<Self> {
        Self::open_with(path, MIGRATIONS)
    }

    /// Copies the database before changing its schema, and applies each step in a transaction.
    fn open_with(path: &Path, migrations: &[&str]) -> Res<Self> {
        let mut c = Connection::open(path).map_err(e)?;
        // Off while the schema changes, or rebuilding a table would delete the rows that belong to it.
        c.pragma_update(None, "foreign_keys", false).map_err(e)?;
        let have: usize = c.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0)).map_err(e)? as usize;
        if have > migrations.len() {
            return Err("This data was saved by a newer version of finxan. Install the latest version to open it. Nothing was changed.".into());
        }
        if have > 0 && have < migrations.len() {
            let backup = backup_path(path, have);
            if !backup.exists() {
                c.execute("VACUUM INTO ?1", [backup.to_string_lossy()]).map_err(e)?;
            }
        }
        for (i, sql) in migrations.iter().enumerate().skip(have) {
            let tx = c.transaction().map_err(e)?;
            tx.execute_batch(sql).map_err(e)?;
            tx.pragma_update(None, "user_version", (i + 1) as i64).map_err(e)?;
            let broken = tx.prepare("PRAGMA foreign_key_check").and_then(|mut s| s.exists([])).map_err(e)?;
            if broken {
                return Err("Your data could not be updated to this version. Nothing was changed.".into());
            }
            tx.commit().map_err(e)?;
        }
        c.pragma_update(None, "foreign_keys", true).map_err(e)?;
        Ok(Db(c))
    }

    pub fn workspaces(&self) -> Res<Vec<Workspace>> {
        let mut s = self.0.prepare("SELECT id,name,role,currency,is_sample,body FROM workspace ORDER BY created_at, rowid").map_err(e)?;
        let rows = s
            .query_map([], |r| Ok(Workspace { id: r.get(0)?, name: r.get(1)?, role: r.get(2)?, currency: r.get(3)?, is_sample: r.get(4)?, body: r.get(5)? }))
            .map_err(e)?;
        rows.collect::<Result<_, _>>().map_err(e)
    }

    pub fn save_workspace(&self, w: &Workspace) -> Res<()> {
        self.0
            .execute(
                "INSERT INTO workspace (id,name,role,currency,is_sample,body) VALUES (?1,?2,?3,?4,?5,?6)
                 ON CONFLICT(id) DO UPDATE SET name=?2, currency=?4, is_sample=?5, body=?6, updated_at=datetime('now')",
                params![w.id, w.name, w.role, w.currency, w.is_sample, w.body],
            )
            .map(drop)
            .map_err(e)
    }

    pub fn delete_workspace(&self, id: &str) -> Res<()> {
        self.0.execute("DELETE FROM workspace WHERE id=?1", [id]).map(drop).map_err(e)
    }

    pub fn setting(&self, key: &str) -> Res<Option<String>> {
        use rusqlite::OptionalExtension;
        self.0.query_row("SELECT value FROM setting WHERE key=?1", [key], |r| r.get(0)).optional().map_err(e)
    }

    pub fn save_setting(&self, key: &str, value: &str) -> Res<()> {
        self.0.execute("INSERT INTO setting VALUES (?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2", [key, value]).map(drop).map_err(e)
    }

    /// Saves one page and its sync position together, so an interrupted sync can resume without gaps.
    /// Records seen before are updated, not duplicated. Returns how many were new.
    pub fn save_payments(&mut self, ws: &str, provider: &str, rows: &[Payment], state: &str) -> Res<usize> {
        let tx = self.0.transaction().map_err(e)?;
        let count = |tx: &rusqlite::Transaction| tx.query_row("SELECT count(*) FROM payment_record WHERE workspace_id=?1", [ws], |r| r.get::<_, i64>(0)).map_err(e);
        let before = count(&tx)?;
        for p in rows {
            tx.execute(
                "INSERT INTO payment_record VALUES (?1,?2,?3,?4,?5,?6,?7,?8)
                 ON CONFLICT(workspace_id,provider,id) DO UPDATE SET kind=?4, amount=?5, fee=?6, currency=?7, date=?8",
                params![ws, provider, p.id, p.kind, p.amount, p.fee, p.currency, p.date],
            )
            .map_err(e)?;
        }
        tx.execute("INSERT INTO sync_state VALUES (?1,?2,?3) ON CONFLICT(workspace_id,provider) DO UPDATE SET state=?3", [ws, provider, state]).map_err(e)?;
        let added = count(&tx)? - before;
        tx.commit().map_err(e)?;
        Ok(added as usize)
    }

    pub fn payments(&self, ws: &str) -> Res<Vec<Payment>> {
        let mut s = self.0.prepare("SELECT provider,id,kind,amount,fee,currency,date FROM payment_record WHERE workspace_id=?1 ORDER BY date DESC").map_err(e)?;
        let rows = s
            .query_map([ws], |r| Ok(Payment { provider: r.get(0)?, id: r.get(1)?, kind: r.get(2)?, amount: r.get(3)?, fee: r.get(4)?, currency: r.get(5)?, date: r.get(6)? }))
            .map_err(e)?;
        rows.collect::<Result<_, _>>().map_err(e)
    }

    pub fn sync_states(&self, ws: &str) -> Res<Vec<(String, String)>> {
        let mut s = self.0.prepare("SELECT provider,state FROM sync_state WHERE workspace_id=?1").map_err(e)?;
        let rows = s.query_map([ws], |r| Ok((r.get(0)?, r.get(1)?))).map_err(e)?;
        rows.collect::<Result<_, _>>().map_err(e)
    }

    pub fn delete_payments(&mut self, ws: &str, provider: &str) -> Res<()> {
        let tx = self.0.transaction().map_err(e)?;
        tx.execute("DELETE FROM payment_record WHERE workspace_id=?1 AND provider=?2", [ws, provider]).map_err(e)?;
        tx.execute("DELETE FROM sync_state WHERE workspace_id=?1 AND provider=?2", [ws, provider]).map_err(e)?;
        tx.commit().map_err(e)
    }
}

fn backup_path(path: &Path, version: usize) -> PathBuf {
    path.with_extension(format!("v{version}.backup.db"))
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Tmp(PathBuf);
    impl Tmp {
        fn new(name: &str) -> Self {
            let d = std::env::temp_dir().join(format!("finxan-test-{}-{name}", std::process::id()));
            std::fs::create_dir_all(&d).unwrap();
            Tmp(d)
        }
        fn db(&self) -> PathBuf {
            self.0.join("finxan.db")
        }
    }
    impl Drop for Tmp {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }
    fn ws(id: &str) -> Workspace {
        Workspace { id: id.into(), name: "W".into(), role: "founder".into(), currency: "INR".into(), is_sample: false, body: r#"{"cash":"0.1"}"#.into() }
    }
    fn pay(id: &str, amount: &str) -> Payment {
        Payment { provider: "stripe".into(), id: id.into(), kind: "payment".into(), amount: amount.into(), fee: "0".into(), currency: "INR".into(), date: "2026-01-01".into() }
    }

    #[test]
    fn survives_reopen() {
        let t = Tmp::new("reopen");
        Db::open(&t.db()).unwrap().save_workspace(&ws("a")).unwrap();
        assert_eq!(Db::open(&t.db()).unwrap().workspaces().unwrap(), vec![ws("a")]);
    }

    #[test]
    fn migration_backs_up_first_and_keeps_data() {
        let t = Tmp::new("migrate");
        Db::open(&t.db()).unwrap().save_workspace(&ws("a")).unwrap();
        let next = [MIGRATIONS[0], MIGRATIONS[1], "ALTER TABLE workspace ADD COLUMN note TEXT"];
        assert_eq!(Db::open_with(&t.db(), &next).unwrap().workspaces().unwrap(), vec![ws("a")]);
        assert_eq!(Db::open(&backup_path(&t.db(), 2)).unwrap().workspaces().unwrap(), vec![ws("a")]);
    }

    #[test]
    fn any_currency_is_kept_and_old_data_survives_the_change() {
        let t = Tmp::new("currency");
        {
            let mut old = Db::open_with(&t.db(), &MIGRATIONS[..1]).unwrap();
            old.save_workspace(&ws("a")).unwrap();
            old.save_workspace(&ws("b")).unwrap();
            old.save_payments("a", "stripe", &[pay("1", "5"), pay("2", "6")], "{}").unwrap();
            assert!(old.save_workspace(&Workspace { currency: "EUR".into(), ..ws("c") }).is_err());
        }
        let db = Db::open(&t.db()).unwrap();
        assert_eq!(db.workspaces().unwrap(), vec![ws("a"), ws("b")]);
        assert_eq!(db.payments("a").unwrap().len(), 2);
        db.save_workspace(&Workspace { currency: "EUR".into(), ..ws("a") }).unwrap();
        assert_eq!(db.workspaces().unwrap()[0].currency, "EUR");
        assert!(db.save_workspace(&Workspace { currency: "euro".into(), ..ws("d") }).is_err());
        db.delete_workspace("a").unwrap();
        assert!(db.payments("a").unwrap().is_empty());
    }

    #[test]
    fn failed_migration_changes_nothing() {
        let t = Tmp::new("fail");
        Db::open(&t.db()).unwrap().save_workspace(&ws("a")).unwrap();
        assert!(Db::open_with(&t.db(), &[MIGRATIONS[0], MIGRATIONS[1], "DROP TABLE workspace; NOT SQL"]).is_err());
        assert_eq!(Db::open(&t.db()).unwrap().workspaces().unwrap(), vec![ws("a")]);
    }

    #[test]
    fn refuses_data_from_a_newer_version() {
        let t = Tmp::new("newer");
        Db::open_with(&t.db(), &[MIGRATIONS[0], MIGRATIONS[1], "CREATE TABLE later (x)"]).unwrap();
        assert!(Db::open(&t.db()).is_err());
    }

    #[test]
    fn payments_do_not_duplicate_or_leak_between_workspaces() {
        let t = Tmp::new("pay");
        let mut db = Db::open(&t.db()).unwrap();
        db.save_workspace(&ws("a")).unwrap();
        db.save_workspace(&ws("b")).unwrap();
        assert_eq!(db.save_payments("a", "stripe", &[pay("1", "5"), pay("2", "6")], "{}").unwrap(), 2);
        assert_eq!(db.save_payments("a", "stripe", &[pay("2", "7"), pay("3", "8")], "{}").unwrap(), 1);
        assert_eq!(db.payments("a").unwrap().len(), 3);
        assert!(db.payments("b").unwrap().is_empty());
        db.delete_workspace("a").unwrap();
        assert!(db.payments("a").unwrap().is_empty());
        assert!(db.sync_states("a").unwrap().is_empty());
    }
}
