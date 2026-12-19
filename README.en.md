[Français](README.md) | **English**

# bash-help

bash-help helps you write and understand Linux commands, in English or French.
It works without the internet and without artificial intelligence, and it never runs your commands: you copy them into the terminal yourself.

## Features

- **Build a command**: search for what you want to do (“copy”, “open port”), fill in the fields, copy the result. The database contains 240 commands: files, text, network, firewall, SSH, updates, Git, Docker, scheduled tasks…
- **Understand a command**: paste it, and each part is explained, including chained commands (`|`, `&&`, `sudo`, `ssh`…).
- **Help while typing**: possible commands and options are shown with their explanation.
- **Edit**: reopen an existing command in a form that is already filled in.
- **Recipes**: all the steps of a task, such as freeing up disk space or backing up a folder every night.
- **Favorites**: save your own commands, with fields to fill in such as `ssh marie@{{server}}`.
- **Warnings**: risky commands are flagged. The absence of a warning does not guarantee that a command is safe.

The Linux application adds two features that the web page does not have:

- **Manuals**: commands missing from the database are explained using the manuals installed on the computer.
- **Keyboard shortcut** (GNOME): select a command in the terminal, then press Super+B. Turn it on in “Help”.

The interface starts in French: click “English” at the top right to switch.

## Install

For Ubuntu 22.04 or later, or Debian 12 or later, on a 64-bit PC:

1. Download the `.deb` file from the [latest release](https://github.com/sebnoy/bash-help/releases/latest).
2. In the download folder, run:

```bash
sudo apt install ./bash-help_*_amd64.deb
```

### Windows

A portable exe is also available, for 64-bit Windows 10 or 11: download `bash-help-<version>.exe` from the [latest release](https://github.com/sebnoy/bash-help/releases/latest) and run it, with no installation.
It helps you write **Linux** commands, to run in WSL or on a Linux server over SSH (no PowerShell commands).
It has neither the manuals nor the keyboard shortcut. The exe is not signed: on first launch, Windows may show “Windows protected your PC”; click “More info”, then “Run anyway”. Check its checksum first against the release's `SHA256SUMS` file.

## Try it without installing

Open `index.html` in a browser.

## Compile the application

### Dependencies

On Ubuntu 22.04 or later, or Debian 12 or later:

```bash
sudo apt update
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

You also need:

- [Rust](https://www.rust-lang.org/tools/install), a recent stable version;
- [Node.js](https://nodejs.org) 20 or later, with npm.

### Build

```bash
npm install
npm run build
```

The package is created in `src-tauri/target/release/bundle/deb/`. To install it:

```bash
sudo apt install ./src-tauri/target/release/bundle/deb/bash-help_*.deb
```

### Release packages (.deb and Windows exe)

From Linux, `./compiler.sh` runs the tests, then creates the `.deb`, the Windows exe and their checksums in `livraison/` (`./compiler.sh linux` or `./compiler.sh windows` for only one of them).
The exe is built for the `x86_64-pc-windows-msvc` target with [cargo-xwin](https://github.com/rust-cross/cargo-xwin):

```bash
rustup target add x86_64-pc-windows-msvc
cargo install --locked cargo-xwin
sudo apt install clang lld llvm
```

### Development

```bash
npm run dev        # runs the application without creating a package
npm test           # runs the tests
npm run licenses   # updates the list of licenses after a dependency change
```

## Code organization

| File | Role |
|---|---|
| `src/commands.js`, `src/linux.js`, `src/dev.js` | Command database |
| `src/recipes.js` | Recipes |
| `src/engine.js` | Parses, explains and builds commands |
| `src/manual.js` | Reads manuals |
| `src/app.js` | Interface |
| `src/en.js` | English translation |
| `src-tauri/` | Application (Tauri) |

## License

Copyright © 2026 Sébastien N. Contact: contact@cypherlux.com

[PolyForm Strict 1.0.0](LICENSE.md): noncommercial use allowed, without redistribution or modification. Only the license text is binding.
