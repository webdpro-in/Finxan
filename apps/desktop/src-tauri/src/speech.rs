//! Turns written text into the sound symbols the voice model reads.
//! English, Japanese and Chinese are handled here. The other languages use the separate espeak-ng program.
use std::{
    collections::HashMap,
    io::Write,
    path::PathBuf,
    process::{Command, Stdio},
    sync::OnceLock,
};

type Res<T> = Result<T, String>;

/// The languages the voice model speaks. The code is the first letter of each voice's name.
pub const LANGS: [&str; 9] = ["a", "b", "j", "z", "e", "f", "h", "i", "p"];

pub fn vocab() -> &'static HashMap<char, i64> {
    static V: OnceLock<HashMap<char, i64>> = OnceLock::new();
    V.get_or_init(|| {
        let m: HashMap<String, i64> = serde_json::from_str(include_str!("data/phonemes.json")).expect("phoneme list");
        m.into_iter().filter_map(|(k, v)| k.chars().next().map(|c| (c, v))).collect()
    })
}

/// Splits text into sentences short enough to speak one at a time.
pub fn sentences(text: &str) -> Vec<String> {
    let c: Vec<char> = text.chars().collect();
    let (mut out, mut now) = (Vec::new(), String::new());
    for (i, &ch) in c.iter().enumerate() {
        now.push(ch);
        let last = c.get(i + 1).is_none_or(|n| n.is_whitespace());
        let long = now.chars().count() > 180 && (matches!(ch, ',' | '，' | '、' | ';') || (now.chars().count() > 240 && ch.is_whitespace()));
        if matches!(ch, '。' | '！' | '？' | '।' | '\n') || (matches!(ch, '.' | '!' | '?') && last) || long {
            out.push(std::mem::take(&mut now));
        }
    }
    out.push(now);
    out.into_iter().map(|s| s.trim().to_string()).filter(|s| s.chars().any(char::is_alphanumeric)).collect()
}

pub struct Espeak {
    pub program: PathBuf,
    /// The folder that contains `espeak-ng-data`.
    pub data: PathBuf,
}
impl Espeak {
    fn run(&self, voice: &str, text: &str) -> Res<String> {
        let mut cmd = Command::new(&self.program);
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x0800_0000);
        }
        // The text goes through the helper's input, because Windows damages letters outside English on a command line.
        // This also stops text that starts with a dash from being read as an option.
        let missing = |_| "The pronunciation helper is missing from this build".to_string();
        let mut child = cmd.arg(format!("--path={}", self.data.display())).args(["-q", "--ipa", "--tie=^", "-b", "1", "-v", voice, "--stdin"]).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(missing)?;
        // The helper drops the last letter unless a line break follows it. Written from its own thread, so long text can't leave both programs waiting for each other.
        let (mut input, words) = (child.stdin.take().ok_or("The pronunciation helper could not read this text")?, format!("{text}\n"));
        let writer = std::thread::spawn(move || input.write_all(words.as_bytes()));
        let out = child.wait_with_output().map_err(missing)?;
        let _ = writer.join();
        if !out.status.success() {
            return Err("The pronunciation helper could not read this text".into());
        }
        let s = String::from_utf8_lossy(&out.stdout);
        // Drops the "(en)" marks it adds when it changes language in the middle of a sentence.
        let (mut clean, mut skip) = (String::new(), false);
        for ch in s.split_whitespace().collect::<Vec<_>>().join(" ").chars() {
            match ch {
                '(' => skip = true,
                ')' => skip = false,
                '.' => {} // Part of how it writes one Hindi sound, not a pause.
                _ if !skip => clean.push(ch),
                _ => {}
            }
        }
        Ok(clean)
    }

    /// Keeps punctuation, which gives the voice its pauses.
    fn phonemes(&self, voice: &str, text: &str) -> Res<String> {
        let c: Vec<char> = text.chars().collect();
        let (mut out, mut part) = (String::new(), String::new());
        for i in 0..=c.len() {
            let ch = c.get(i).copied();
            let digit = |n: Option<&char>| n.is_some_and(|x| x.is_ascii_digit());
            let inside = matches!(ch, Some('.' | ',')) && i > 0 && digit(c.get(i - 1)) && digit(c.get(i + 1));
            let mark = ch.is_some_and(|x| !inside && ".,;:!?¿¡—…।()\"“”«»".contains(x));
            if ch.is_none() || mark {
                if part.chars().any(char::is_alphanumeric) {
                    if part.starts_with(' ') && !out.is_empty() {
                        out.push(' ');
                    }
                    out.push_str(&self.run(voice, part.trim())?);
                }
                part.clear();
                match ch {
                    Some('।') => out.push('.'),
                    Some('«') => out.push('“'),
                    Some('»') => out.push('”'),
                    Some(x) => out.push(x),
                    None => {}
                }
            } else if let Some(x) = ch {
                part.push(x);
            }
        }
        for (from, to) in [("a^ɪ", "I"), ("a^ʊ", "W"), ("d^z", "ʣ"), ("d^ʒ", "ʤ"), ("e^ɪ", "A"), ("o^ʊ", "O"), ("ə^ʊ", "Q"), ("s^s", "S"), ("t^s", "ʦ"), ("t^ʃ", "ʧ"), ("ɔ^ɪ", "Y")] {
            out = out.replace(from, to);
        }
        Ok(out.replace(['^', '-'], ""))
    }

    /// English words that aren't in the dictionary, such as product names.
    fn english_word(&self, word: &str, british: bool) -> Res<String> {
        let mut p = self.run(if british { "en-gb" } else { "en-us" }, word)?;
        for (from, to) in [("ʔˌn\u{329}", "ʔn"), ("ʔn\u{329}", "ʔn"), ("a^ɪ", "I"), ("a^ʊ", "W"), ("d^ʒ", "ʤ"), ("e^ɪ", "A"), ("t^ʃ", "ʧ"), ("ɔ^ɪ", "Y"), ("ə^l", "ᵊl"), ("ʲo", "jo"), ("ʲə", "jə"), ("ʲ", ""), ("ɚ", "əɹ"), ("e^ə", if british { "ɛː" } else { "e^ə" }), ("o^ʊ", if british { "o^ʊ" } else { "O" }), ("ə^ʊ", if british { "Q" } else { "ə^ʊ" })] {
            p = p.replace(from, to);
        }
        p = p.replace('e', "A").replace('r', "ɹ").replace(['x', 'ç'], "k").replace('ɐ', "ə").replace('ɬ', "l").replace(['\u{303}', '\u{329}'], "");
        if british {
            p = p.replace("iə", "ɪə");
        } else {
            p = p.replace("ɜːɹ", "ɜɹ").replace("ɜː", "ɜɹ").replace("ɪə", "iə").replace('ː', "");
        }
        Ok(p.replace('o', "ɔ").replace('ɾ', "T").replace('ʔ', "t").replace('^', ""))
    }
}

struct Unknown {
    espeak: Espeak,
    british: bool,
}
impl misaki_rs::Fallback for Unknown {
    fn phonemize(&self, word: &str) -> Result<String, misaki_rs::fallback::FallbackError> {
        // Without the helper an unknown word is left out, and the rest is still spoken.
        Ok(self.espeak.english_word(word, self.british).unwrap_or_default())
    }
}

/// Loads each language's dictionary the first time that language is used.
pub struct Speech {
    program: PathBuf,
    data: PathBuf,
    english: [OnceLock<misaki_rs::G2P>; 2],
    japanese: OnceLock<Option<jpreprocess::JPreprocess<jpreprocess::DefaultTokenizer>>>,
    chinese: OnceLock<jieba_rs::Jieba>,
}
impl Speech {
    pub fn new(program: PathBuf, data: PathBuf) -> Self {
        Self { program, data, english: Default::default(), japanese: OnceLock::new(), chinese: OnceLock::new() }
    }
    fn espeak(&self) -> Espeak {
        Espeak { program: self.program.clone(), data: self.data.clone() }
    }
    pub fn phonemes(&self, lang: &str, text: &str) -> Res<String> {
        match lang {
            "a" | "b" => self.english(text, lang == "b"),
            "j" => self.japanese(text),
            "z" => self.chinese(text),
            _ => {
                let voice = match lang {
                    "e" => "es",
                    "f" => "fr-fr",
                    "h" => "hi",
                    "i" => "it",
                    "p" => "pt-br",
                    _ => return Err("finxan doesn't have a voice for that language".into()),
                };
                self.espeak().phonemes(voice, text)
            }
        }
    }
    fn english(&self, text: &str, british: bool) -> Res<String> {
        let g = self.english[british as usize].get_or_init(|| {
            let lang = if british { misaki_rs::Language::EnglishGB } else { misaki_rs::Language::EnglishUS };
            misaki_rs::G2P::with_fallback(lang, Some(Box::new(Unknown { espeak: self.espeak(), british })))
        });
        g.g2p(text).map(|(p, _)| p).map_err(|_| "finxan could not read this text aloud".to_string())
    }
    fn japanese(&self, text: &str) -> Res<String> {
        use jpreprocess::{kind::JPreprocessDictionaryKind, JPreprocess, SystemDictionaryConfig};
        let jp = self.japanese.get_or_init(|| SystemDictionaryConfig::Bundled(JPreprocessDictionaryKind::NaistJdic).load().ok().map(|d| JPreprocess::with_dictionaries(d, None)));
        let jp = jp.as_ref().ok_or("The Japanese dictionary could not be opened")?;
        let mut out = String::new();
        for (latin, part) in runs(text, |c| c.is_ascii_alphabetic()) {
            if latin {
                out.push_str(&self.english(&part, false)?);
                continue;
            }
            let mut njd = jp.text_to_njd(&part).map_err(|_| "finxan could not read this Japanese text".to_string())?;
            njd.preprocess();
            for n in &njd.nodes {
                let kana = n.get_pron().to_pure_string();
                // The point inside 40.53 is a word, "ten". Only a mark with no sound of its own is a pause.
                let sounds = kana_sounds(&kana);
                if let Some(p) = punctuation(n.get_string()).filter(|_| sounds.is_empty()) {
                    out = out.trim_end().to_string();
                    out.push_str(p);
                } else {
                    out.push_str(&sounds);
                    // Endings and particles join the word before them.
                    out.push(' ');
                }
            }
        }
        Ok(out.trim().to_string())
    }
    fn chinese(&self, text: &str) -> Res<String> {
        let jieba = self.chinese.get_or_init(jieba_rs::Jieba::new);
        let mut out = String::new();
        for (han, part) in runs(&chinese_numbers(text), is_han) {
            if han {
                let words: Vec<String> = jieba.cut(&part, true).into_iter().map(|w| chinese_word(w.word)).collect();
                out.push_str(&words.join(" "));
            } else if part.chars().any(|c| c.is_ascii_alphabetic()) {
                out.push(' ');
                out.push_str(&self.english(part.trim(), false)?);
                out.push(' ');
            } else {
                part.chars().for_each(|c| match punctuation(&c.to_string()) {
                    Some(p) => out.push_str(p),
                    None => out.push(c),
                });
            }
        }
        Ok(out.trim().to_string())
    }
}

fn is_han(c: char) -> bool {
    ('\u{4e00}'..='\u{9fff}').contains(&c)
}
fn runs(text: &str, yes: impl Fn(char) -> bool) -> Vec<(bool, String)> {
    let mut out: Vec<(bool, String)> = Vec::new();
    for c in text.chars() {
        let k = yes(c);
        match out.last_mut() {
            Some((same, s)) if *same == k => s.push(c),
            _ => out.push((k, c.to_string())),
        }
    }
    out
}
fn punctuation(s: &str) -> Option<&'static str> {
    Some(match s {
        "、" | "，" | "," => ", ",
        "。" | "．" | "." => ". ",
        "！" | "!" => "! ",
        "？" | "?" => "? ",
        "：" | ":" => ": ",
        "；" | ";" => "; ",
        "（" | "(" | "「" | "《" | "）" | ")" | "」" | "》" => " ",
        _ => return None,
    })
}

fn kana_sounds(kana: &str) -> String {
    static T: OnceLock<HashMap<String, String>> = OnceLock::new();
    let t = T.get_or_init(|| serde_json::from_str(include_str!("data/kana.json")).expect("kana table"));
    // Katakana and hiragana are the same sounds, a fixed distance apart.
    let c: Vec<char> = kana.chars().map(|c| if ('ァ'..='ヶ').contains(&c) { char::from_u32(c as u32 - 0x60).unwrap_or(c) } else { c }).collect();
    let get = |s: &[char]| t.get(&s.iter().collect::<String>());
    let (mut out, mut i) = (String::new(), 0);
    while i < c.len() {
        if let Some(p) = c.get(i..i + 2).and_then(get) {
            out.push_str(p);
            i += 2;
            continue;
        }
        match c[i] {
            'ー' => out.push('ː'),
            'っ' => out.push('ʔ'),
            'ん' => {
                let next = c.get(i + 1..i + 2).and_then(get).and_then(|p| p.chars().next());
                out.push(match next {
                    Some('m' | 'p' | 'b') => 'm',
                    Some('k' | 'ɡ') => 'ŋ',
                    Some('ɲ' | 'ʨ' | 'ʥ') => 'ɲ',
                    Some('n' | 't' | 'd' | 'ɾ' | 'z') => 'n',
                    _ => 'ɴ',
                });
            }
            _ => {
                if let Some(p) = get(&c[i..=i]) {
                    out.push_str(p);
                }
            }
        }
        i += 1;
    }
    out
}

/// Words whose characters have more than one reading, for the terms a finance answer uses.
const READINGS: [(&str, &str); 22] = [
    ("银行", "yin2 hang2"), ("行业", "hang2 ye4"), ("增长", "zeng1 zhang3"), ("长期", "chang2 qi1"), ("还款", "huan2 kuan3"), ("偿还", "chang2 huan2"), ("归还", "gui1 huan2"), ("还清", "huan2 qing1"), ("重新", "chong2 xin1"), ("重要", "zhong4 yao4"), ("数字", "shu4 zi4"), ("数据", "shu4 ju4"), ("少于", "shao3 yu2"),
    ("为", "wei2"), ("因为", "yin1 wei4"), ("得", "de5"), ("了", "le5"), ("地", "de5"), ("的", "de5"), ("都", "dou1"), ("还", "hai2"), ("会", "hui4"),
];
fn chinese_word(w: &str) -> String {
    use pinyin::ToPinyin;
    if let Some((_, p)) = READINGS.iter().find(|(k, _)| *k == w) {
        return p.split(' ').map(syllable).collect();
    }
    w.to_pinyin().flatten().map(|p| syllable(p.with_tone_num_end())).collect()
}

/// One pinyin syllable, such as "zhong1", to sounds.
fn syllable(p: &str) -> String {
    let tone = match p.chars().last() {
        Some('1') => "→",
        Some('2') => "↗",
        Some('3') => "↓",
        Some('4') => "↘",
        _ => "",
    };
    let s = p.trim_end_matches(|c: char| c.is_ascii_digit()).replace('v', "ü");
    if s == "er" {
        return format!("ɚ{tone}");
    }
    let (start, rest) = ["zh", "ch", "sh", "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "j", "q", "x", "r", "z", "c", "s"].iter().find_map(|i| s.strip_prefix(i).map(|r| (*i, r.to_string()))).unwrap_or(("", s.clone()));
    let end = match (start, rest.as_str()) {
        ("", r) if r.starts_with('y') => match &r[1..] {
            "i" | "in" | "ing" => r[1..].to_string(),
            "u" => "ü".into(),
            "ue" => "üe".into(),
            "uan" => "üan".into(),
            "un" => "ün".into(),
            "ou" => "iou".into(),
            x => format!("i{x}"),
        },
        ("", "wu") => "u".into(),
        ("", "wei") => "uei".into(),
        ("", "wen") => "uen".into(),
        ("", r) if r.starts_with('w') => format!("u{}", &r[1..]),
        ("j" | "q" | "x", r) if r.starts_with('u') => format!("ü{}", &r[1..]),
        (_, "iu") => "iou".into(),
        (_, "ui") => "uei".into(),
        (_, "un") => "uen".into(),
        (_, r) => r.to_string(),
    };
    let head = match start {
        "zh" => "ꭧ", "ch" => "ꭧʰ", "sh" => "ʂ", "b" => "p", "p" => "pʰ", "d" => "t", "t" => "tʰ", "g" => "k", "k" => "kʰ", "h" => "x", "j" => "ʨ", "q" => "ʨʰ", "x" => "ɕ", "r" => "ɻ", "z" => "ʦ", "c" => "ʦʰ", other => other,
    };
    // 0 marks where the tone goes.
    let tail = match end.as_str() {
        "i" if matches!(start, "zh" | "ch" | "sh" | "r" | "z" | "c" | "s") => "ɨ0",
        "a" => "a0", "ai" => "ai0", "an" => "a0n", "ang" => "a0ŋ", "ao" => "au0", "e" => "ɤ0", "ei" => "ei0", "en" => "ə0n", "eng" => "ə0ŋ", "i" => "i0", "ia" => "ja0", "ian" => "jɛ0n", "iang" => "ja0ŋ", "iao" => "jau0", "ie" => "je0", "in" => "i0n", "iou" => "jou0", "ing" => "i0ŋ", "iong" => "jʊ0ŋ", "ong" => "ʊ0ŋ", "ou" => "ou0", "u" => "u0", "uei" => "wei0", "ua" => "wa0", "uai" => "wai0", "uan" => "wa0n", "uen" => "wə0n", "uang" => "wa0ŋ", "ueng" => "wə0ŋ", "uo" | "o" => "wo0", "ü" => "y0", "üe" => "ɥe0", "üan" => "ɥɛ0n", "ün" => "y0n",
        _ => "",
    };
    format!("{head}{}", tail.replace('0', tone))
}

/// Writes digits the way they are said in Chinese. Works on text, so no value is changed or rounded.
fn chinese_numbers(text: &str) -> String {
    let c: Vec<char> = text.chars().collect();
    let (mut out, mut i) = (String::new(), 0);
    let take = |mut k: usize| { let s = k; while c.get(k).is_some_and(|x| x.is_ascii_digit()) { k += 1 } (s, k) };
    while i < c.len() {
        if !c[i].is_ascii_digit() {
            out.push(c[i]);
            i += 1;
            continue;
        }
        let (s, e) = take(i);
        let mut say = chinese_whole(&c[s..e].iter().collect::<String>());
        i = e;
        if c.get(e) == Some(&'.') && c.get(e + 1).is_some_and(|x| x.is_ascii_digit()) {
            let (s, e) = take(e + 1);
            say.push('点');
            c[s..e].iter().for_each(|d| say.push(DIGITS[*d as usize - 48]));
            i = e;
        }
        if c.get(i) == Some(&'%') {
            say = format!("百分之{say}");
            i += 1;
        }
        out.push_str(&say);
    }
    out
}
const DIGITS: [char; 10] = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
fn chinese_whole(d: &str) -> String {
    let d = d.trim_start_matches('0');
    if d.is_empty() {
        return "零".into();
    }
    if d.len() > 16 {
        return d.bytes().map(|b| DIGITS[b as usize - 48]).collect();
    }
    let (mut out, mut zero) = (String::new(), false);
    let mut group = false;
    for (i, b) in d.bytes().enumerate() {
        let (place, n) = (d.len() - 1 - i, b as usize - 48);
        if n == 0 {
            zero = true;
        } else {
            if zero && !out.is_empty() {
                out.push('零');
            }
            zero = false;
            group = true;
            if !(n == 1 && place % 4 == 1 && out.is_empty()) {
                out.push(DIGITS[n]);
            }
            out.push_str(["", "十", "百", "千"][place % 4]);
        }
        if place % 4 == 0 {
            if group {
                out.push_str(["", "万", "亿", "万亿"][place / 4]);
            }
            group = false;
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn splits_sentences_but_not_decimals() {
        assert_eq!(sentences("You keep 40.53%. Cash lasts 12 months!"), ["You keep 40.53%.", "Cash lasts 12 months!"]);
        assert_eq!(sentences("現金は12か月。はい。"), ["現金は12か月。", "はい。"]);
        assert!(sentences(" ... ").is_empty());
    }
    #[test]
    fn says_chinese_numbers() {
        for (d, w) in [("0", "零"), ("12", "十二"), ("105", "一百零五"), ("500000", "五十万"), ("20000000", "二千万"), ("100000000", "一亿"), ("1010", "一千零一十")] {
            assert_eq!(chinese_whole(d), w);
        }
        assert_eq!(chinese_numbers("40.53%"), "百分之四十点五三");
    }
    #[test]
    fn chinese_and_japanese_sounds() {
        assert_eq!(["zhong1", "guo2", "xue2", "shi4", "you3", "de5"].map(syllable), ["ꭧʊ→ŋ", "kwo↗", "ɕɥe↗", "ʂɨ↘", "jou↓", "tɤ"]);
        assert_eq!(kana_sounds("シャチョー"), "ɕaʨoː");
        assert_eq!(kana_sounds("ニッポン"), "ɲiʔpoɴ");
    }
    #[test]
    fn every_voice_symbol_is_known() {
        let s = Speech::new("".into(), "".into());
        for (l, t) in [("j", "現金は12か月もちます。"), ("z", "资金可以用12个月。"), ("a", "Your cash lasts 12 months.")] {
            let p = s.phonemes(l, t).unwrap();
            let bad: String = p.chars().filter(|c| !vocab().contains_key(c)).collect();
            assert!(bad.is_empty() && p.len() > 15, "{l}: {p} has {bad:?}");
        }
    }
}
