# Pemeriksaan manual

Tes di folder ini butuh program luar atau situs yang sudah tayang, jadi tidak dijalankan CI. Jalankan dari folder utama proyek.

| Perintah | Kapan | Kebutuhan |
| --- | --- | --- |
| `node tests/manual/ytdlp-options.ts` | `src/core/ytdlp-builder.ts` berubah | `yt-dlp` sebagai paket Python |
| `node tests/manual/shells.ts` | `src/core/ytdlp-builder.ts` berubah | Bash, Zsh, dan `pwsh` (yang tidak ada akan dilewati) |
| `bash tests/manual/make-lab.sh`, lalu `node tests/manual/lab.ts bash` | `src/core/ytdlp-builder.ts` berubah | `yt-dlp` dan `ffmpeg` |
| `node tests/manual/returning-visitor.ts chromium before`, lalu `after` setelah rilis | setiap rilis | situs live |
| `E2E_URL=https://juntools.vercel.app npm run test:e2e` | setiap rilis | situs live |

`webkit.sh` menjalankan WebKit Playwright di Fedora; caranya ada di dalam file itu.
