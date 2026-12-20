# Letters for Zenter ✉️

A small private mailbox of letters.

- **Reading:** open the site, type the secret word once, and every letter is there as an envelope, newest first.
- **Writing:** go to `#/write`, write the letter, choose the paper, ink and envelope, then tap **Put it in her mailbox**.

## Privacy

Letters are encrypted in the browser (AES-256-GCM, key derived from the secret word with PBKDF2) before they are saved in `letters/`. The files in this repository are unreadable without the secret word. The word itself is never stored here.

## Writing from a new device

The first time you send from a device, the site asks for:
1. the same secret word, and
2. a GitHub fine-grained token: github.com → Settings → Developer settings → Fine-grained tokens → Repository access: only **letters**, Permissions → **Contents: Read and write**.

Both stay on that device only.
