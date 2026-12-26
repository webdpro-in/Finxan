fn main() {
    // The speech libraries ask which macOS version is running, using a helper from the C compiler that Rust doesn't link by itself.
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        let out = std::process::Command::new("clang").arg("--print-resource-dir").output().expect("the Xcode command line tools are needed");
        println!("cargo:rustc-link-search=native={}/lib/darwin", String::from_utf8_lossy(&out.stdout).trim());
        println!("cargo:rustc-link-lib=static=clang_rt.osx");
    }
    tauri_build::build()
}
