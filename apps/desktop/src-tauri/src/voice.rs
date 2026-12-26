//! Speaking and listening. Both models run on this computer, and no sound leaves it or is saved.
use crate::speech::{sentences, vocab, Speech, LANGS};
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use std::{
    collections::VecDeque,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering::SeqCst},
        Arc, Mutex,
    },
    time::{Duration, Instant},
};

type Res<T> = Result<T, String>;
const VOICE_RATE: u32 = 24_000;
const EAR_RATE: u32 = 16_000;
/// A question longer than this is cut off.
const LISTEN_MAX: Duration = Duration::from_secs(60);

pub struct Voice {
    dir: PathBuf,
    speech: Speech,
    model: Mutex<Option<ort::session::Session>>,
    ear: Mutex<Option<whisper_rs::WhisperContext>>,
    /// Changes whenever speaking should stop, so an older reply can't carry on.
    turn: AtomicU64,
    recording: Mutex<Option<Recording>>,
}
struct Recording {
    stop: Arc<AtomicBool>,
    done: std::thread::JoinHandle<Res<Vec<f32>>>,
}

fn err<E: std::fmt::Display>(what: &'static str) -> impl Fn(E) -> String {
    move |_| what.to_string()
}

impl Voice {
    pub fn new(dir: PathBuf, helper: PathBuf) -> Self {
        Self { speech: Speech::new(helper, dir.clone()), dir, model: Mutex::new(None), ear: Mutex::new(None), turn: AtomicU64::new(0), recording: Mutex::new(None) }
    }
    pub fn ready(&self) -> bool {
        self.dir.join("kokoro.onnx").exists() && self.dir.join("whisper.bin").exists()
    }

    /// The sound of one sentence, 24,000 samples a second.
    pub fn sound(&self, lang: &str, voice: &str, speed: f32, sentence: &str) -> Res<Vec<f32>> {
        // The voice name becomes a file name, so only the known shape is allowed.
        if !LANGS.contains(&lang) || !voice.starts_with(lang) || !voice.chars().all(|c| c.is_ascii_lowercase() || c == '_') {
            return Err("Choose a voice that matches the language".into());
        }
        let style = std::fs::read(self.dir.join("voices").join(format!("{voice}.bin"))).map_err(err("That voice is missing from this build"))?;
        let known = vocab();
        let mut ids: Vec<i64> = self.speech.phonemes(lang, sentence)?.chars().filter_map(|c| known.get(&c).copied()).collect();
        ids.truncate(508);
        if ids.is_empty() {
            return Ok(vec![]);
        }
        // Each voice has one row of 256 numbers for every sentence length.
        let row = ids.len() * 256 * 4;
        let style: Vec<f32> = style.get(row..row + 1024).ok_or("That voice file is damaged")?.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
        ids.insert(0, 0);
        ids.push(0);
        let bad = "finxan could not create the voice";
        let mut guard = self.model.lock().map_err(err("The voice is busy. Restart finxan."))?;
        if guard.is_none() {
            let threads = std::thread::available_parallelism().map_or(2, |n| (n.get() / 2).clamp(1, 4));
            // finxan sends no usage data, so the library's own switch is off too.
            let env = ort::init().with_telemetry(false).build().map_err(err(bad))?;
            // The library's last speed-up step crashes on Intel and AMD processors while it reads this voice, so it is left out there.
            use ort::session::builder::GraphOptimizationLevel::{Level2, All};
            let level = if cfg!(target_arch = "x86_64") { Level2 } else { All };
            let s = ort::session::Session::builder(&env).map_err(err(bad))?.with_optimization_level(level).map_err(err(bad))?.with_intra_threads(threads).map_err(err(bad))?.commit_from_file(self.dir.join("kokoro.onnx")).map_err(err("The voice model is missing or damaged"))?;
            *guard = Some(s);
        }
        let session = guard.as_mut().ok_or(bad)?;
        use ort::value::Tensor;
        let n = ids.len();
        let out = session
            .run(ort::inputs![
                "input_ids" => Tensor::from_array(([1, n], ids)).map_err(err(bad))?,
                "style" => Tensor::from_array(([1usize, 256], style)).map_err(err(bad))?,
                "speed" => Tensor::from_array(([1usize], vec![speed.clamp(0.6, 1.6)])).map_err(err(bad))?
            ])
            .map_err(err(bad))?;
        let (_, wave) = out[0].try_extract_tensor::<f32>().map_err(err(bad))?;
        // A smaller model once lost its sound on M1 Macs. An error is better than silence.
        if wave.iter().any(|x| !x.is_finite()) {
            return Err(bad.into());
        }
        Ok(wave.to_vec())
    }

    /// Speaks until the text ends or `hush` is called. Each sentence starts playing while the next is prepared.
    pub fn say(&self, lang: &str, voice: &str, speed: f32, text: &str) -> Res<()> {
        let mine = self.turn.fetch_add(1, SeqCst) + 1;
        let current = || self.turn.load(SeqCst) == mine;
        let queue: Arc<Mutex<VecDeque<f32>>> = Arc::default();
        let mut player = None;
        for s in sentences(text) {
            if !current() {
                return Ok(());
            }
            let wave = self.sound(lang, voice, speed, &s)?;
            if player.is_none() {
                player = Some(play(queue.clone())?);
            }
            let rate = player.as_ref().map_or(VOICE_RATE, |p| p.1);
            queue.lock().map_err(err("The speaker is busy"))?.extend(resample(&wave, VOICE_RATE, rate));
        }
        while current() && queue.lock().is_ok_and(|q| !q.is_empty()) {
            std::thread::sleep(Duration::from_millis(30));
        }
        if current() && player.is_some() {
            // Lets the last sound leave the speaker.
            std::thread::sleep(Duration::from_millis(180));
        }
        Ok(())
    }
    pub fn hush(&self) {
        self.turn.fetch_add(1, SeqCst);
    }

    /// Starts the microphone. `level` gets the loudness about ten times a second, for the screen.
    pub fn listen(&self, level: impl Fn(f32) + Send + 'static) -> Res<()> {
        self.hush();
        let mut now = self.recording.lock().map_err(err("The microphone is busy"))?;
        if let Some(old) = now.take() {
            old.stop.store(true, SeqCst);
            let _ = old.done.join();
        }
        let stop = Arc::new(AtomicBool::new(false));
        let (tell, started) = std::sync::mpsc::channel();
        let flag = stop.clone();
        let done = std::thread::spawn(move || record(&flag, &tell, level));
        started.recv_timeout(Duration::from_secs(20)).map_err(err("The microphone didn't start"))??;
        *now = Some(Recording { stop, done });
        Ok(())
    }
    /// Stops the microphone and forgets what it heard.
    pub fn cancel(&self) {
        if let Some(r) = self.recording.lock().ok().and_then(|mut g| g.take()) {
            r.stop.store(true, SeqCst);
            let _ = r.done.join();
        }
    }
    /// Stops the microphone and returns the words. The recording is only ever in memory.
    pub fn heard(&self, lang: &str) -> Res<String> {
        let r = self.recording.lock().map_err(err("The microphone is busy"))?.take().ok_or("The microphone isn't on")?;
        r.stop.store(true, SeqCst);
        let sound = r.done.join().map_err(|_| "The microphone stopped unexpectedly".to_string())??;
        self.words(lang, &sound)
    }

    /// Speech to text. `sound` has 16,000 samples a second.
    pub fn words(&self, lang: &str, sound: &[f32]) -> Res<String> {
        let loud = sound.chunks(1600).map(loudness).fold(0.0, f32::max);
        if sound.len() < EAR_RATE as usize / 3 || loud < 0.004 {
            return Ok(String::new());
        }
        let (code, hint) = match lang {
            "a" | "b" => ("en", "Runway, burn rate, dilution, ESOP, EMI, MOIC, IRR, lakh, crore."),
            "j" => ("ja", "資金、株式の希薄化、利益、融資、評価額。"),
            "z" => ("zh", "资金、股权稀释、利润、贷款、估值。"),
            "e" => ("es", "Dilución, liquidez, beneficio, préstamo, valoración."),
            "f" => ("fr", "Dilution, trésorerie, bénéfice, prêt, valorisation."),
            "h" => ("hi", "रनवे, डाइल्यूशन, हिस्सेदारी, मुनाफ़ा, ईएमआई, निवेश।"),
            "i" => ("it", "Diluizione, liquidità, utile, prestito, valutazione."),
            "p" => ("pt", "Diluição, caixa, lucro, empréstimo, avaliação."),
            _ => return Err("finxan can't listen in that language".into()),
        };
        let bad = "finxan could not understand the recording";
        let mut guard = self.ear.lock().map_err(err("Listening is busy. Restart finxan."))?;
        if guard.is_none() {
            whisper_rs::install_logging_hooks();
            let path = self.dir.join("whisper.bin");
            *guard = Some(whisper_rs::WhisperContext::new_with_params(&path, whisper_rs::WhisperContextParameters::default()).map_err(err("The listening model is missing or damaged"))?);
        }
        // The model needs at least a second of sound.
        let mut sound = sound.to_vec();
        sound.resize(sound.len().max(EAR_RATE as usize * 5 / 4), 0.0);
        let ear = guard.as_ref().ok_or(bad)?;
        // The hint helps with money words, but it sometimes makes the model return nothing. Then it listens again without it.
        for hint in [Some(hint), None] {
            let mut state = ear.create_state().map_err(err(bad))?;
            let mut p = whisper_rs::FullParams::new(whisper_rs::SamplingStrategy::BeamSearch { beam_size: 3, patience: -1.0 });
            p.set_language(Some(code));
            if let Some(h) = hint {
                p.set_initial_prompt(h);
            }
            p.set_n_threads(std::thread::available_parallelism().map_or(2, |n| (n.get() / 2).clamp(1, 4)) as i32);
            p.set_no_context(true);
            p.set_suppress_nst(true);
            p.set_print_progress(false);
            p.set_print_realtime(false);
            p.set_print_special(false);
            p.set_print_timestamps(false);
            state.full(p, &sound).map_err(err(bad))?;
            let text: String = state.as_iter().filter_map(|s| s.to_str_lossy().ok().map(|t| t.into_owned())).collect();
            if !text.trim().is_empty() {
                return Ok(text.trim().to_string());
            }
        }
        Ok(String::new())
    }
}

fn loudness(s: &[f32]) -> f32 {
    (s.iter().map(|x| x * x).sum::<f32>() / s.len().max(1) as f32).sqrt()
}

/// Changes the sample rate. Averages when going down, so high sounds don't fold into noise.
fn resample(s: &[f32], from: u32, to: u32) -> Vec<f32> {
    if from == to || s.is_empty() {
        return s.to_vec();
    }
    let step = from as f64 / to as f64;
    let n = (s.len() as f64 / step) as usize;
    (0..n)
        .map(|i| {
            let at = i as f64 * step;
            if step > 1.0 {
                let (a, b) = (at as usize, ((at + step).ceil() as usize).min(s.len()));
                s[a..b].iter().sum::<f32>() / (b - a).max(1) as f32
            } else {
                let (a, part) = (at as usize, (at.fract()) as f32);
                s[a] * (1.0 - part) + s.get(a + 1).copied().unwrap_or(s[a]) * part
            }
        })
        .collect()
}

fn play(queue: Arc<Mutex<VecDeque<f32>>>) -> Res<(cpal::Stream, u32)> {
    let bad = "finxan could not use your speakers. Check the sound output on your computer.";
    let device = cpal::default_host().default_output_device().ok_or(bad)?;
    let format = device.default_output_config().map_err(err(bad))?;
    let (channels, rate) = (format.channels().max(1) as usize, format.sample_rate());
    let fill = move |out: &mut [f32]| {
        let mut q = queue.lock().unwrap_or_else(|e| e.into_inner());
        for frame in out.chunks_mut(channels) {
            frame.fill(q.pop_front().unwrap_or(0.0));
        }
    };
    if format.sample_format() != cpal::SampleFormat::F32 {
        return Err(bad.into());
    }
    let stream = device.build_output_stream(format.config(), move |o: &mut [f32], _: &_| fill(o), |_| {}, None).map_err(err(bad))?;
    stream.play().map_err(err(bad))?;
    Ok((stream, rate))
}

fn record(stop: &AtomicBool, tell: &std::sync::mpsc::Sender<Res<()>>, level: impl Fn(f32)) -> Res<Vec<f32>> {
    let bad = "finxan can't use the microphone. Allow it in your computer's privacy settings, then try again.";
    let heard: Arc<Mutex<Vec<f32>>> = Arc::default();
    let open = || -> Res<(cpal::Stream, u32)> {
        let device = cpal::default_host().default_input_device().ok_or("No microphone was found")?;
        let format = device.default_input_config().map_err(err(bad))?;
        let channels = format.channels().max(1) as usize;
        let rate = format.sample_rate();
        let sink = heard.clone();
        let add = move |mut frames: Vec<f32>| {
            if channels > 1 {
                frames = frames.chunks(channels).map(|f| f.iter().sum::<f32>() / f.len() as f32).collect();
            }
            sink.lock().unwrap_or_else(|e| e.into_inner()).extend(frames);
        };
        let config = format.config();
        let stream = match format.sample_format() {
            cpal::SampleFormat::F32 => device.build_input_stream(config, move |d: &[f32], _: &_| add(d.to_vec()), |_| {}, None),
            cpal::SampleFormat::I16 => device.build_input_stream(config, move |d: &[i16], _: &_| add(d.iter().map(|x| *x as f32 / 32768.0).collect()), |_| {}, None),
            _ => return Err(bad.into()),
        }
        .map_err(err(bad))?;
        stream.play().map_err(err(bad))?;
        Ok((stream, rate))
    };
    let (stream, rate) = match open() {
        Ok(x) => x,
        Err(e) => {
            let _ = tell.send(Err(e.clone()));
            return Err(e);
        }
    };
    let _ = tell.send(Ok(()));
    let (from, mut seen) = (Instant::now(), 0);
    while !stop.load(SeqCst) && from.elapsed() < LISTEN_MAX {
        std::thread::sleep(Duration::from_millis(90));
        let now = heard.lock().unwrap_or_else(|e| e.into_inner());
        level(loudness(&now[seen..]));
        seen = now.len();
    }
    // Waiting for a stop keeps the words until they are asked for.
    drop(stream);
    while !stop.load(SeqCst) {
        std::thread::sleep(Duration::from_millis(50));
        if from.elapsed() > LISTEN_MAX * 3 {
            return Ok(vec![]);
        }
    }
    let sound = std::mem::take(&mut *heard.lock().unwrap_or_else(|e| e.into_inner()));
    Ok(resample(&sound, rate, EAR_RATE))
}

/// Calls `on` when Fn goes down or up while a finxan window is in front. Needs no permission.
#[cfg(target_os = "macos")]
pub fn watch_fn(on: impl Fn(bool) + 'static) {
    use objc2_app_kit::{NSEvent, NSEventMask, NSEventModifierFlags};
    const FN: u16 = 63;
    let block = block2::RcBlock::new(move |e: std::ptr::NonNull<NSEvent>| -> *mut NSEvent {
        let event = unsafe { e.as_ref() };
        if event.keyCode() == FN {
            on(event.modifierFlags().contains(NSEventModifierFlags::Function));
        }
        e.as_ptr()
    });
    let watch = unsafe { NSEvent::addLocalMonitorForEventsMatchingMask_handler(NSEventMask::FlagsChanged, &block) };
    // Kept for as long as the app runs.
    std::mem::forget(watch);
}
#[cfg(not(target_os = "macos"))]
pub fn watch_fn(_: impl Fn(bool) + 'static) {}

pub fn helper(folder: &Path) -> PathBuf {
    folder.join(if cfg!(windows) { "espeak-ng.exe" } else { "espeak-ng" })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn voice() -> Option<Voice> {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("voice");
        // FINXAN_APP tests the files inside a finished Mac app instead.
        let app = std::env::var("FINXAN_APP").ok().map(|a| Path::new(&a).join("Contents"));
        let v = match &app {
            Some(a) => Voice::new(a.join("Resources/voice"), helper(&a.join("MacOS"))),
            None => Voice::new(dir.clone(), helper(&dir)),
        };
        if !v.ready() {
            eprintln!("Skipped: run `node apps/desktop/scripts/voice.mjs` first");
        }
        v.ready().then_some(v)
    }
    fn tidy(s: &str) -> String {
        // Hindi vowel signs are dropped: the listener often swaps similar ones, and matching in the app ignores them too.
        s.to_lowercase().chars().filter(|c| c.is_alphanumeric() && !('\u{900}'..='\u{903}').contains(c) && !('\u{93a}'..='\u{94f}').contains(c)).collect()
    }

    /// Speaks a sentence in every language, then listens to it. Both halves have to work for the words to come back.
    #[test]
    fn hears_what_it_says_in_every_language() {
        let Some(v) = voice() else { return };
        let mut missed = vec![];
        for (lang, name, text, want) in [
            ("a", "af_heart", "Your cash lasts twelve months, and you keep forty percent of the company.", &["cash", "months", "company"][..]),
            ("b", "bf_emma", "Your profit this month is five lakh rupees.", &["profit", "month"]),
            // On some computers the listener writes a similar word for money, or splits 12 into "ten, two". So this checks only the shared signs.
            ("j", "jf_alpha", "現金は12か月もちます。", &["金", "月"]),
            ("z", "zf_xiaoxiao", "你的资金可以用12个月。", &["资金", "月"]),
            ("e", "ef_dora", "Tu dinero dura doce meses y tu empresa crece.", &["dinero", "meses", "empresa"]),
            ("f", "ff_siwis", "Votre argent dure douze mois et votre entreprise grandit.", &["argent", "mois", "entreprise"]),
            ("h", "hf_alpha", "आपका पैसा बारह महीने चलेगा।", &["पैसा", "मही"]),
            ("i", "if_sara", "I tuoi soldi durano dodici mesi e la tua azienda cresce.", &["soldi", "mesi", "azienda"]),
            ("p", "pf_dora", "Seu dinheiro dura doze meses e sua empresa cresce.", &["dinheiro", "meses", "empresa"]),
        ] {
            let sound = v.sound(lang, name, 1.0, text).unwrap();
            let heard = v.words(lang, &resample(&sound, VOICE_RATE, EAR_RATE)).unwrap();
            eprintln!("{lang} {:.1}s  {text}  ->  {heard}", sound.len() as f32 / VOICE_RATE as f32);
            if !want.iter().all(|w| tidy(&heard).contains(&tidy(w))) {
                missed.push(format!("{lang}: {heard}"));
            }
        }
        assert!(missed.is_empty(), "{missed:?}");
    }
    /// Windows used to damage these letters on their way to the pronunciation helper.
    #[test]
    fn letters_outside_english_keep_their_sound() {
        let Some(v) = voice() else { return };
        for (lang, text, want) in [("h", "पैसा बारह महीने", "bˈaːɾəh"), ("f", "bénéfice", "benefˈis"), ("e", "año", "ˈaɲo"), ("p", "ação", "asˈ")] {
            let p = v.speech.phonemes(lang, text).unwrap();
            assert!(p.contains(want), "{lang}: {text} became {p}");
        }
        // Text can't be read as an option, and long text can't get stuck.
        assert!(!v.speech.phonemes("e", "--version").unwrap().contains("eSpeak"));
        assert!(v.speech.phonemes("e", &"El dinero dura doce meses ".repeat(4000)).unwrap().len() > 50_000);
    }
    #[test]
    fn all_54_voices_are_here_and_load() {
        let Some(v) = voice() else { return };
        let names: Vec<String> = std::fs::read_dir(v.dir.join("voices")).unwrap().map(|f| f.unwrap().path().file_stem().unwrap().to_string_lossy().into_owned()).collect();
        assert_eq!(names.len(), 54);
        assert!(std::fs::read_dir(v.dir.join("voices")).unwrap().all(|f| f.unwrap().metadata().unwrap().len() == 510 * 256 * 4));
    }
    #[test]
    fn refuses_bad_voices_and_silence() {
        let Some(v) = voice() else { return };
        for (l, n) in [("a", "../../finxan"), ("a", "bf_emma"), ("x", "xf_none"), ("a", "af/heart")] {
            assert!(v.sound(l, n, 1.0, "Hello").is_err());
        }
        assert_eq!(v.words("a", &vec![0.0; 32_000]).unwrap(), "");
    }
    #[test]
    fn resampling_keeps_length_and_level() {
        let s = vec![0.5; 48_000];
        for to in [16_000, 24_000, 44_100, 96_000] {
            let r = resample(&s, 48_000, to);
            assert!(r.len().abs_diff(to as usize) < 2 && r.iter().all(|x| (x - 0.5).abs() < 1e-4));
        }
    }
    /// Makes sound files from a list of lines: language, voice, words. Used for the samples on the website.
    #[test]
    #[ignore = "writes files"]
    fn export_samples() {
        let (Some(v), Ok(list), Ok(to)) = (voice(), std::env::var("FINXAN_LINES"), std::env::var("FINXAN_OUT")) else { return };
        for line in std::fs::read_to_string(list).unwrap().lines() {
            let c: Vec<&str> = line.split('\t').collect();
            let sound: Vec<f32> = sentences(c[2]).iter().flat_map(|s| v.sound(c[0], c[1], 1.0, s).unwrap()).collect();
            let bytes: Vec<u8> = sound.iter().flat_map(|x| x.to_le_bytes()).collect();
            std::fs::write(Path::new(&to).join(format!("{}.f32", c[0])), bytes).unwrap();
            eprintln!("{} heard as: {}", c[0], v.words(c[0], &resample(&sound, VOICE_RATE, EAR_RATE)).unwrap());
        }
    }
    /// Amounts must be said as written. The sounds are checked, because a listener can mishear a correct number.
    #[test]
    fn says_numbers_exactly() {
        let Some(v) = voice() else { return };
        for (l, t, want) in [
            ("j", "52か月", "ɡo ʥɨː ɲi"), ("j", "40.53パーセント", "joɴ ʥɨʔ teɴ ɡoː saɴ"), ("j", "500000ルピー", "ɡo ʥɨː maɴ"),
            ("z", "1.98倍", "i→tjɛ↓n ʨjou↓ pa→"), ("z", "15500000卢比", "i→ʨʰjɛ→n"), ("h", "52 महीने", "bˈaːwən"), ("h", "40.53 प्रतिशत", "cˈaːlis dˌəsəmlˈoː pˈãc tˈiːn"),
            ("e", "40,53 por ciento", "kwaɾˈɛnta kˌoma θinkwˌɛntaitɾˈes"), ("f", "40,53 pour cent", "kaʁɑ̃t viʁɡyl sɛ̃kɑ̃ttʁwˈa"), ("i", "40,53 per cento", "kʊaɾˈaːnta vˈirɡola ʧinkwˈantatrˈe"), ("p", "40,53 por cento", "kwˌaɾˈAŋtæ vˈirɡulˌæ siŋkwˈAŋtæitrˈes"),
            ("a", "1.55 crore rupees", "wˈʌn pYnt fˈIv fˈIv"), ("a", "40.53 percent", "fˈɔɹTi pYnt fˈIv θɹˈi"), ("a", "minus 5.05 lakh rupees", "mˈInəs fˈIv pYnt zˈɪɹO fˈIv"),
        ] {
            // "ã" can be written as one character or as two. Both sound the same.
            let one = |s: &str| s.replace("a\u{303}", "\u{e3}");
            let got = one(&v.speech.phonemes(l, t).unwrap());
            assert!(got.contains(&one(want)), "{l} {t}: {got}");
        }
    }
}
