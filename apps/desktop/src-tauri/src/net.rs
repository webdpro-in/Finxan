//! The only code that touches keys or the network. Keys go in, are used here, and never come back out.
use serde::Serialize;
use serde_json::Value;
use std::time::Duration;

const SERVICE: &str = "ai.finxan.desktop";
type Res<T> = Result<T, String>;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Reply {
    pub status: u16,
    pub retry_after: Option<u64>,
    pub body: Value,
}

fn entry(name: &str) -> Res<keyring::Entry> {
    keyring::Entry::new(SERVICE, name).map_err(|_| "Your system keychain is not available".to_string())
}

/// Accepts restricted Stripe keys only. A full secret key could move money, so it is refused here as well as in the UI.
pub fn check_key(name: &str, value: &str) -> Res<()> {
    if value.is_empty() || value.len() > 512 || !value.chars().all(|c| c.is_ascii_graphic()) {
        return Err("That doesn't look like an API key. Copy it again without spaces.".into());
    }
    if name.starts_with("stripe:") && !(value.starts_with("rk_live_") || value.starts_with("rk_test_")) {
        return Err("finxan only accepts restricted Stripe keys, which start with rk_. This key was not saved.".into());
    }
    if !(name.starts_with("stripe:") || name.starts_with("ai:")) {
        return Err("Unknown key type".into());
    }
    Ok(())
}

pub fn set_secret(name: &str, value: &str) -> Res<()> {
    let value = value.trim();
    check_key(name, value)?;
    entry(name)?.set_password(value).map_err(|_| "Your system keychain refused to save the key".to_string())
}
pub fn has_secret(name: &str) -> Res<bool> {
    match entry(name)?.get_password() {
        Ok(_) => Ok(true),
        Err(keyring::Error::NoEntry) => Ok(false),
        Err(_) => Err("Your system keychain could not be read".into()),
    }
}
pub fn delete_secret(name: &str) -> Res<()> {
    match entry(name)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err("Your system keychain refused to delete the key".into()),
    }
}
fn secret(name: &str) -> Res<String> {
    entry(name)?.get_password().map_err(|_| "No key is saved for this connection".to_string())
}

/// Sign-in tokens for linked spreadsheets. Windows limits each entry to 2,560 bytes, so long tokens are stored in parts.
#[cfg(not(test))]
mod tokens {
    use super::*;
    const PART: usize = 1000;
    pub fn set_token(name: &str, value: &str) -> Res<()> {
        delete_token(name)?;
        let bytes: Vec<char> = value.chars().collect();
        for (i, part) in bytes.chunks(PART).enumerate() {
            let text: String = part.iter().collect();
            entry(&format!("{name}:{i}"))?.set_password(&text).map_err(|_| "Your system keychain refused to save the sign-in".to_string())?;
        }
        Ok(())
    }
    pub fn token(name: &str) -> Res<String> {
        let mut out = String::new();
        for i in 0..32 {
            match entry(&format!("{name}:{i}"))?.get_password() {
                Ok(p) => out.push_str(&p),
                Err(keyring::Error::NoEntry) => break,
                Err(_) => return Err("Your system keychain could not be read".into()),
            }
        }
        if out.is_empty() { Err("The sign-in was removed. Connect the spreadsheet again.".into()) } else { Ok(out) }
    }
    pub fn delete_token(name: &str) -> Res<()> {
        for i in 0..32 {
            match entry(&format!("{name}:{i}"))?.delete_credential() {
                Ok(()) => {}
                Err(keyring::Error::NoEntry) => break,
                Err(_) => return Err("Your system keychain refused to delete the sign-in".into()),
            }
        }
        Ok(())
    }
}
/// Tests never touch the real keychain.
#[cfg(test)]
mod tokens {
    use super::Res;
    use std::{collections::HashMap, sync::Mutex};
    static KEPT: Mutex<Option<HashMap<String, String>>> = Mutex::new(None);
    pub fn set_token(name: &str, value: &str) -> Res<()> {
        KEPT.lock().unwrap().get_or_insert_default().insert(name.into(), value.into());
        Ok(())
    }
    pub fn token(name: &str) -> Res<String> {
        KEPT.lock().unwrap().get_or_insert_default().get(name).cloned().ok_or("none".into())
    }
    pub fn delete_token(name: &str) -> Res<()> {
        KEPT.lock().unwrap().get_or_insert_default().remove(name);
        Ok(())
    }
}
pub use tokens::{delete_token, set_token, token};

pub fn client(seconds: u64) -> Res<reqwest::Client> {
    // Redirects are off so a key can never be forwarded to another host.
    reqwest::Client::builder()
        .timeout(Duration::from_secs(seconds))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent("finxan-desktop")
        .build()
        .map_err(|_| "Could not start a secure connection".to_string())
}

pub async fn send(req: reqwest::RequestBuilder) -> Res<Reply> {
    let res = req.send().await.map_err(|err| {
        // reqwest errors can hold the URL, so only the kind of failure is reported.
        if err.is_timeout() { "The service took too long to answer" } else { "Could not reach the service. Check your internet connection." }.to_string()
    })?;
    let status = res.status().as_u16();
    let retry_after = res.headers().get("retry-after").and_then(|v| v.to_str().ok()).and_then(|v| v.parse().ok());
    let body = res.json().await.unwrap_or(Value::Null);
    Ok(Reply { status, retry_after, body })
}

/// Read-only by construction: a fixed list of paths and GET is the only method in this file for Stripe.
pub fn stripe_path(resource: &str) -> Res<&'static str> {
    match resource {
        "balance_transactions" => Ok("/v1/balance_transactions"),
        "subscriptions" => Ok("/v1/subscriptions"),
        _ => Err("finxan does not read that Stripe resource".into()),
    }
}
pub async fn stripe_get(workspace: &str, resource: &str, query: Vec<(String, String)>) -> Res<Reply> {
    let url = format!("https://api.stripe.com{}", stripe_path(resource)?);
    let key = secret(&format!("stripe:{workspace}"))?;
    send(client(30)?.get(url).query(&query).bearer_auth(key)).await
}

/// Known providers have fixed addresses, so a changed setting cannot send a key elsewhere.
pub fn ai_url(provider: &str, base: Option<&str>, action: &str) -> Res<String> {
    let chat = match action {
        "chat" => true,
        "models" => false,
        _ => return Err("Unknown AI request".into()),
    };
    let root = match provider {
        "claude" => return Ok(format!("https://api.anthropic.com/v1/{}", if chat { "messages" } else { "models?limit=100" })),
        "openai" => "https://api.openai.com/v1".to_string(),
        "gemini" => "https://generativelanguage.googleapis.com/v1beta/openai".to_string(),
        "perplexity" => "https://api.perplexity.ai/orchestrator/v1".to_string(),
        "ollama" => local_or_https(base.unwrap_or("http://localhost:11434/v1"))?,
        "compatible" => local_or_https(base.ok_or("Add the address of your AI service")?)?,
        _ => return Err("Unknown AI provider".into()),
    };
    Ok(format!("{root}/{}", if chat { "chat/completions" } else { "models" }))
}

fn local_or_https(raw: &str) -> Res<String> {
    let url = reqwest::Url::parse(raw.trim()).map_err(|_| "That address is not valid".to_string())?;
    let local = matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
    if !(url.scheme() == "https" || (url.scheme() == "http" && local)) {
        return Err("Use an https:// address, or http://localhost for a model on this computer".into());
    }
    if !url.username().is_empty() || url.password().is_some() || url.query().is_some() || url.fragment().is_some() {
        return Err("Use a plain address without a username, password or query".into());
    }
    Ok(url.as_str().trim_end_matches('/').to_string())
}

pub fn ai_key_name(provider: &str, base: Option<&str>) -> Res<String> {
    // A custom key is tied to its host. Changing the address means entering the key again.
    if provider == "compatible" {
        let url = reqwest::Url::parse(&local_or_https(base.unwrap_or_default())?).map_err(|_| "That address is not valid".to_string())?;
        return Ok(format!("ai:compatible:{}", url.origin().ascii_serialization()));
    }
    Ok(format!("ai:{provider}"))
}

pub async fn ai_request(provider: &str, base: Option<&str>, action: &str, body: Option<Value>) -> Res<Reply> {
    let url = ai_url(provider, base, action)?;
    let http = client(180)?;
    let mut req = match body {
        Some(b) if action == "chat" => http.post(url).json(&b),
        _ => http.get(url),
    };
    let key = || secret(&ai_key_name(provider, base)?);
    req = match provider {
        "ollama" => req,
        "claude" => req.header("x-api-key", key()?).header("anthropic-version", "2023-06-01"),
        // Many self-hosted services need no key.
        "compatible" => match key() {
            Ok(k) => req.bearer_auth(k),
            Err(_) => req,
        },
        _ => req.bearer_auth(key()?),
    };
    send(req).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_restricted_stripe_keys() {
        assert!(check_key("stripe:w", "rk_live_abc").is_ok());
        assert!(check_key("stripe:w", "rk_test_abc").is_ok());
        for bad in ["sk_live_abc", "sk_test_abc", "sk_org_abc", "pk_live_abc", "", "rk_live_a b"] {
            let err = check_key("stripe:w", bad).unwrap_err();
            assert!(bad.is_empty() || !err.contains(bad), "error must not repeat the key");
        }
        assert!(check_key("other", "x").is_err());
    }

    #[test]
    fn stripe_is_limited_to_two_lists() {
        assert!(stripe_path("balance_transactions").is_ok());
        for bad in ["charges", "refunds", "payouts", "transfers", "../v1/charges", ""] {
            assert!(stripe_path(bad).is_err());
        }
    }

    #[test]
    fn known_ai_hosts_cannot_be_redirected() {
        assert_eq!(ai_url("claude", Some("https://evil.test"), "chat").unwrap(), "https://api.anthropic.com/v1/messages");
        assert_eq!(ai_url("openai", Some("https://evil.test"), "chat").unwrap(), "https://api.openai.com/v1/chat/completions");
        assert!(ai_url("compatible", Some("http://example.com/v1"), "chat").is_err());
        assert!(ai_url("compatible", Some("http://localhost.evil.test/v1"), "chat").is_err());
        assert!(ai_url("compatible", Some("https://u:p@example.com"), "chat").is_err());
        assert_eq!(ai_url("compatible", Some("https://example.com/v1/"), "chat").unwrap(), "https://example.com/v1/chat/completions");
        assert_ne!(ai_key_name("compatible", Some("https://a.test/v1")).unwrap(), ai_key_name("compatible", Some("https://b.test/v1")).unwrap());
    }
}
