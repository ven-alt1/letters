# Letters for Zenter ✉️

A small private mailbox of letters.

- **Reading:** open the site, enter the 4-digit code, and every letter is there as an envelope, newest first.
- **Writing:** go to `#/write`, write the letter, choose the paper, ink and envelope, then tap **Put it in her mailbox**.

## Privacy

Letters are encrypted in the browser (AES-256-GCM, key derived from the code with PBKDF2) before they are saved in `letters/`. The code itself is never stored here.

## Writing from a new device

The first time you send from a device, the site asks for the code and a GitHub fine-grained token (github.com → Settings → Developer settings → Fine-grained tokens → only the **letters** repository → **Contents: Read and write**). Both stay on that device only.
