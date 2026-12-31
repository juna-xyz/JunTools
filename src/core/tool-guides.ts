import type { LocaleCode } from './locale'

export interface ToolGuide {
  steps: readonly string[]
  questions: readonly { q: string; a: string }[]
}

/**
 * How to use each tool, by tool id. Shown below the tool and written into its HTML page by the build, so
 * that search engines and visitors without JavaScript can read it. Button names are the ones on screen.
 */
export const TOOL_GUIDES: Readonly<Record<string, Readonly<Record<LocaleCode, ToolGuide>>>> = {
  'jpg-to-pdf': {
    id: {
      steps: [
        'Pilih foto JPG, PNG, WebP, atau HEIC. Boleh banyak sekaligus.',
        'Geser untuk mengurutkan dan putar foto yang miring. Pilih kertas A4, F4, atau Letter.',
        'Tekan Konversi, lalu unduh PDF-nya.',
      ],
      questions: [
        { q: 'Apakah foto HEIC dari iPhone bisa?', a: 'Bisa. Pilih langsung dari galeri, tidak perlu diubah ke JPG dulu.' },
        { q: 'Bagaimana supaya PDF-nya kecil?', a: 'Pilih kompresi Kecil / LMS-Ready. Kalau portal meminta batas tertentu, misalnya 500 KB, lanjutkan hasilnya ke Kompres PDF.' },
        { q: 'Apakah fotoku diunggah ke server?', a: 'Tidak. PDF dibuat di browser HP atau laptopmu.' },
      ],
    },
    en: {
      steps: [
        'Choose JPG, PNG, WebP, or HEIC photos. You can pick many at once.',
        'Drag to reorder and rotate sideways photos. Choose A4, F4, or Letter paper.',
        'Press Convert, then download the PDF.',
      ],
      questions: [
        { q: 'Do HEIC photos from an iPhone work?', a: 'Yes. Pick them straight from your gallery; there is no need to turn them into JPG first.' },
        { q: 'How do I keep the PDF small?', a: 'Choose the Small / LMS-Ready compression. If a portal asks for a limit such as 500 KB, continue with Compress PDF.' },
        { q: 'Are my photos uploaded to a server?', a: 'No. The PDF is made in the browser of your phone or laptop.' },
      ],
    },
  },
  'doc-scanner': {
    id: {
      steps: [
        'Tekan Aktifkan Kamera dan arahkan ke kertas, atau unggah foto yang sudah ada.',
        'Mode Auto memotret sendiri saat tepi kertas terlihat. Kalau tepinya kurang pas, geser keempat sudutnya.',
        'Tambah halaman lain bila perlu, lalu unduh sebagai PDF, gambar, atau ZIP.',
      ],
      questions: [
        { q: 'Kenapa tepi kertas tidak terdeteksi?', a: 'Taruh kertas di alas yang warnanya berbeda dan cari cahaya yang rata. Kalau tetap sulit, pakai Mode Manual dan atur keempat sudutnya sendiri.' },
        { q: 'Bisa untuk scan KTP?', a: 'Bisa. Pilih preset Scan KTP / Kartu supaya bentuknya sesuai ukuran kartu.' },
        { q: 'Apakah gambar kamera dikirim ke server?', a: 'Tidak. Pencarian tepi kertas berjalan di perangkatmu, termasuk model AI-nya.' },
      ],
    },
    en: {
      steps: [
        'Press Enable Camera and point it at the paper, or upload a photo you already have.',
        'Auto Mode takes the picture by itself once it sees the edges. If they are off, drag the four corners.',
        'Add more pages if you need them, then download a PDF, images, or a ZIP.',
      ],
      questions: [
        { q: 'Why are the paper edges not found?', a: 'Put the paper on a surface of a different colour, in even light. If it still fails, use Manual Mode and set the four corners yourself.' },
        { q: 'Can I scan an ID card?', a: 'Yes. Choose the ID card scan preset so the result gets the shape of a card.' },
        { q: 'Are camera images sent to a server?', a: 'No. The search for the paper edges runs on your device, including its AI model.' },
      ],
    },
  },
  'compress-pdf': {
    id: {
      steps: [
        'Pilih satu PDF, maksimal 150 MB.',
        'Pilih Teks Tetap Tajam, atau Target Ukuran kalau portal meminta batas seperti 300 KB, 500 KB, atau 1 MB.',
        'Tekan Kompres PDF, bandingkan ukurannya, lalu unduh.',
      ],
      questions: [
        { q: 'Kenapa hasilnya tidak jauh lebih kecil?', a: 'PDF yang isinya hanya teks memang sudah kecil. Yang bisa dikecilkan banyak adalah foto dan hasil scan di dalamnya.' },
        { q: 'Apakah teksnya masih bisa disalin?', a: 'Di mode Teks Tetap Tajam, ya. Di mode Target Ukuran, halaman bisa diubah menjadi gambar supaya muat, jadi simpan juga file aslinya.' },
        { q: 'Kenapa ada yang tetap di atas batas?', a: 'Dokumen dengan banyak halaman punya ukuran terkecil yang masih terbaca. Coba bagi dulu dengan Split PDF, lalu kompres tiap bagiannya.' },
      ],
    },
    en: {
      steps: [
        'Choose one PDF of up to 150 MB.',
        'Choose Sharp Text, or Size Target if a portal asks for a limit such as 300 KB, 500 KB, or 1 MB.',
        'Press Compress PDF, compare the sizes, then download.',
      ],
      questions: [
        { q: 'Why is the result not much smaller?', a: 'A PDF that only holds text is small already. What shrinks a lot are the photos and scans inside.' },
        { q: 'Can I still copy the text?', a: 'In Sharp Text mode, yes. In Size Target mode pages may become images so that the file fits, so keep the original too.' },
        { q: 'Why does it sometimes stay above the limit?', a: 'A document with many pages has a smallest size at which it is still readable. Split it with Split PDF first, then compress each part.' },
      ],
    },
  },
  'sign-pdf': {
    id: {
      steps: [
        'Pilih PDF yang mau ditandatangani dan buka halamannya.',
        'Gambar tanda tangan, foto dari kertas putih, atau ketik namamu. Tekan Pakai tanda tangan ini.',
        'Geser dan ubah ukurannya di halaman, lalu tekan Buat PDF Bertanda Tangan.',
      ],
      questions: [
        { q: 'Apakah ini tanda tangan elektronik tersertifikasi?', a: 'Bukan. Ini gambar tanda tangan di atas PDF, seperti tanda tangan basah yang dipindai. Untuk dokumen yang mewajibkan sertifikat, pakai penyedia PSrE.' },
        { q: 'Bagaimana kalau PDF-nya sudah memakai e-Meterai?', a: 'JunTools akan memberi peringatan, karena e-Meterai dan tanda tangan digital tidak lagi terbaca valid setelah PDF disimpan ulang. Simpan file aslinya.' },
        { q: 'Apakah tanda tanganku disimpan?', a: 'Tidak. Tanda tangan hanya ada di halaman ini dan hilang saat kamu menutup atau memuat ulang.' },
      ],
    },
    en: {
      steps: [
        'Choose the PDF to sign and go to the right page.',
        'Draw your signature, photograph it on white paper, or type your name. Press Use this signature.',
        'Move and resize it on the page, then press Create Signed PDF.',
      ],
      questions: [
        { q: 'Is this a certified electronic signature?', a: 'No. It is a picture of your signature on the PDF, like a scanned handwritten one. If a document requires a certificate, use a certified provider.' },
        { q: 'What if the PDF already has a digital signature?', a: 'JunTools warns you, because digital signatures and e-Meterai stamps no longer verify once a PDF is saved again. Keep the original file.' },
        { q: 'Is my signature stored?', a: 'No. It only exists on this page and is gone once you close or reload it.' },
      ],
    },
  },
  'watermark-doc': {
    id: {
      steps: [
        'Pilih foto KTP, foto dokumen, atau PDF.',
        'Pilih tulisan cepat seperti Verifikasi, atau tulis tujuannya sendiri. Atur pola dan transparansinya.',
        'Tekan Buat Watermark, lalu unduh hasilnya.',
      ],
      questions: [
        { q: 'Tulisan apa yang paling aman untuk KTP?', a: 'Sebutkan tujuan dan penerimanya, misalnya “Khusus pendaftaran Bank ABC”, lalu tambahkan tanggal. Salinan itu jadi sulit dipakai untuk keperluan lain.' },
        { q: 'Apakah watermark-nya bisa dihapus orang?', a: 'Untuk PDF, biarkan Kunci permanen menyala. Watermark menyatu dengan halaman sehingga tidak bisa dihapus di aplikasi PDF, tetapi teksnya menjadi gambar.' },
        { q: 'Apakah foto KTP-ku diunggah?', a: 'Tidak. Foto diproses di perangkatmu dan tidak dikirim ke mana pun.' },
      ],
    },
    en: {
      steps: [
        'Choose a photo of an ID card or document, or a PDF.',
        'Choose a quick text such as Verification, or write the purpose yourself. Set the pattern and opacity.',
        'Press Create Watermark, then download the result.',
      ],
      questions: [
        { q: 'What text is safest for an ID card?', a: 'Name the purpose and who it is for, such as “Only for registering at Bank ABC”, and add the date. That makes the copy hard to use for anything else.' },
        { q: 'Can someone remove the watermark?', a: 'For PDFs, leave Lock permanently on. The watermark becomes part of the page, so PDF editors cannot remove it, but the text turns into an image.' },
        { q: 'Is the photo of my ID uploaded?', a: 'No. It is processed on your device and not sent anywhere.' },
      ],
    },
  },
  'id-photo-sheet': {
    id: {
      steps: [
        'Pilih foto wajah, atau buka tab KTP Bolak-Balik untuk menyusun kartu.',
        'Pilih ukuran 2×3, 3×4, atau 4×6 dan warna latar. Atur posisi wajah di dalam oval.',
        'Pilih kertas dan jumlah foto, lalu tekan Buat Lembar Cetak.',
      ],
      questions: [
        { q: 'Bagaimana supaya ukuran cetaknya pas?', a: 'Saat mencetak, pilih skala 100% atau Ukuran sebenarnya, bukan Sesuaikan halaman.' },
        { q: 'Kenapa ganti latarnya kurang rapi?', a: 'Hasil terbaik didapat dari foto berlatar polos dan terang. Coba geser toleransinya, lalu periksa bagian rambut di pratinjau.' },
        { q: 'Berapa foto dalam satu lembar A4?', a: 'Untuk ukuran 3×4 muat 36 foto. Jumlahnya bisa kamu kurangi.' },
      ],
    },
    en: {
      steps: [
        'Choose a portrait, or open the Two-sided ID tab to lay out a card.',
        'Choose 2×3, 3×4, or 4×6 cm and a background colour. Place the face inside the oval.',
        'Choose the paper and the number of photos, then press Create Print Sheet.',
      ],
      questions: [
        { q: 'How do I get the right size on paper?', a: 'When printing, choose 100% scale or Actual size, not Fit to page.' },
        { q: 'Why does the new background look rough?', a: 'Photos with a plain, bright background work best. Move the tolerance slider and check the hair in the preview.' },
        { q: 'How many photos fit on one A4 sheet?', a: 'At 3×4 cm, 36 photos. You can lower the number.' },
      ],
    },
  },
  'merge-pdf': {
    id: {
      steps: [
        'Pilih dua PDF atau lebih.',
        'Geser untuk mengurutkan, atau urutkan menurut nama dengan A–Z.',
        'Tekan Gabungkan, lalu unduh satu PDF berisi semuanya.',
      ],
      questions: [
        { q: 'Apakah ada batas jumlah file?', a: 'Tidak ada. Batasnya hanya memori perangkatmu, jadi di HP lebih aman menggabungkan sedikit demi sedikit.' },
        { q: 'Apakah kualitasnya berubah?', a: 'Tidak. Halaman disalin apa adanya. Isian formulir tetap terlihat, tetapi tidak bisa diubah lagi.' },
        { q: 'Kenapa ada PDF yang ditolak?', a: 'PDF itu dikunci dengan kata sandi atau rusak. Minta versi tanpa kunci kepada pemiliknya.' },
      ],
    },
    en: {
      steps: [
        'Choose two or more PDFs.',
        'Drag to reorder, or sort them by name with A–Z.',
        'Press Merge, then download one PDF with everything in it.',
      ],
      questions: [
        { q: 'Is there a limit to the number of files?', a: 'No. Only the memory of your device sets a limit, so on a phone it is safer to merge a few at a time.' },
        { q: 'Does the quality change?', a: 'No. Pages are copied as they are. Form answers stay visible but can no longer be edited.' },
        { q: 'Why was a PDF refused?', a: 'It is protected with a password or damaged. Ask its owner for an unlocked copy.' },
      ],
    },
  },
  'split-pdf': {
    id: {
      steps: [
        'Pilih satu PDF.',
        'Tulis halaman yang mau diambil, misalnya 1-3, 5. Atau pilih Split All Pages untuk memisahkan semuanya.',
        'Tekan tombol Ekstrak atau Pecah, lalu unduh PDF atau ZIP-nya.',
      ],
      questions: [
        { q: 'Bagaimana cara menulis rentang halaman?', a: 'Pakai tanda hubung untuk rentang dan koma sebagai pemisah. Contoh 1-3, 5, 8-10 mengambil tujuh halaman.' },
        { q: 'Apakah halaman lain ikut terbawa diam-diam?', a: 'Tidak. File hasil hanya berisi halaman yang kamu pilih, jadi aman untuk dikirim.' },
        { q: 'Mau memilih halaman sambil melihat isinya?', a: 'Pakai Atur Halaman PDF. Di sana kamu bisa menghapus, memutar, dan mengurutkan halaman lewat gambarnya.' },
      ],
    },
    en: {
      steps: [
        'Choose one PDF.',
        'Write the pages you want, such as 1-3, 5. Or choose Split All Pages to separate every page.',
        'Press Extract or Split, then download the PDF or ZIP.',
      ],
      questions: [
        { q: 'How do I write a page range?', a: 'Use a hyphen for a range and commas between ranges. For example, 1-3, 5, 8-10 takes seven pages.' },
        { q: 'Do other pages stay hidden in the file?', a: 'No. The new file only holds the pages you chose, so it is safe to send.' },
        { q: 'Want to see the pages while you choose?', a: 'Use Organize PDF Pages. There you delete, rotate, and reorder pages by their picture.' },
      ],
    },
  },
  'organize-pdf': {
    id: {
      steps: [
        'Pilih satu PDF. Semua halamannya tampil sebagai gambar kecil.',
        'Geser untuk mengurutkan, atau pakai tombol panah, putar, dan hapus di bawah tiap halaman.',
        'Tekan Simpan PDF, lalu unduh hasilnya.',
      ],
      questions: [
        { q: 'Kalau salah hapus bagaimana?', a: 'Tekan Urungkan untuk membatalkan satu langkah, atau Kembalikan semua untuk mulai dari awal. File aslimu tidak pernah berubah.' },
        { q: 'Apakah halaman yang dihapus masih ada di dalam file?', a: 'Tidak. Isinya benar-benar tidak ikut disimpan, bukan cuma disembunyikan.' },
        { q: 'Apa yang tidak ikut tersimpan?', a: 'Bookmark tidak ikut, dan isian formulir tidak bisa diubah lagi. JunTools memberi tahu kalau PDF-mu memilikinya.' },
      ],
    },
    en: {
      steps: [
        'Choose one PDF. All of its pages appear as small pictures.',
        'Drag to reorder, or use the arrow, rotate, and delete buttons below each page.',
        'Press Save PDF, then download the result.',
      ],
      questions: [
        { q: 'What if I delete the wrong page?', a: 'Press Undo to take back one step, or Restore all to start over. Your original file never changes.' },
        { q: 'Is a deleted page still somewhere in the file?', a: 'No. Its content is left out of the new file, not just hidden.' },
        { q: 'What is not kept?', a: 'Bookmarks are left out, and form answers can no longer be edited. JunTools tells you if your PDF has them.' },
      ],
    },
  },
  'pdf-to-image': {
    id: {
      steps: [
        'Pilih satu PDF.',
        'Pilih semua halaman atau rentang tertentu, lalu JPG atau PNG dan resolusinya.',
        'Tekan Render, lalu unduh satu per satu atau sekaligus dalam ZIP.',
      ],
      questions: [
        { q: 'Resolusi mana yang sebaiknya dipakai?', a: '2x Tajam cukup untuk dibaca di HP dan dikirim lewat chat. Pakai 3x Tinggi untuk dicetak.' },
        { q: 'Lebih baik JPG atau PNG?', a: 'JPG lebih kecil dan cocok untuk foto atau scan. PNG lebih bersih untuk teks dan garis tipis.' },
      ],
    },
    en: {
      steps: [
        'Choose one PDF.',
        'Choose all pages or a range, then JPG or PNG and the resolution.',
        'Press Render, then download images one by one or all at once as a ZIP.',
      ],
      questions: [
        { q: 'Which resolution should I use?', a: '2x Sharp is enough to read on a phone and send in a chat. Use 3x High for printing.' },
        { q: 'Is JPG or PNG better?', a: 'JPG is smaller and suits photos and scans. PNG is cleaner for text and thin lines.' },
      ],
    },
  },
  'zip-compressor': {
    id: {
      steps: [
        'Pilih file atau satu folder penuh. Semua format bisa.',
        'Pilih tingkat kompresi. Seimbang cocok untuk kebanyakan file.',
        'Tekan Kompres ke ZIP, lalu unduh arsipnya.',
      ],
      questions: [
        { q: 'Kenapa ZIP berisi foto atau video hampir sama besarnya?', a: 'JPG dan MP4 sudah terkompresi sejak awal. Untuk memperkecilnya, pakai Image Compressor atau Video Compressor dulu.' },
        { q: 'Apakah susunan foldernya tetap?', a: 'Ya. Subfolder tetap di tempatnya, dan file sistem seperti .DS_Store bisa dilewati.' },
      ],
    },
    en: {
      steps: [
        'Choose files or a whole folder. Every format works.',
        'Choose a compression level. Balanced suits most files.',
        'Press Compress to ZIP, then download the archive.',
      ],
      questions: [
        { q: 'Why is a ZIP of photos or videos almost as large?', a: 'JPG and MP4 files are compressed already. To make them smaller, use Image Compressor or Video Compressor first.' },
        { q: 'Does the folder structure stay the same?', a: 'Yes. Subfolders stay where they are, and system files such as .DS_Store can be left out.' },
      ],
    },
  },
  'image-converter': {
    id: {
      steps: [
        'Pilih foto HEIC, WebP, AVIF, PNG, JPG, BMP, atau GIF. Boleh banyak sekaligus.',
        'Pilih format JPG, PNG, atau WebP, atau pakai preset seperti Kirim WA.',
        'Tekan Konversi, lalu unduh satu per satu atau sekaligus.',
      ],
      questions: [
        { q: 'Kenapa foto iPhone tidak bisa dibuka di laptop?', a: 'iPhone menyimpan foto sebagai HEIC, yang belum didukung semua program. Ubah ke JPG di sini.' },
        { q: 'Apakah lokasi di foto ikut tersimpan?', a: 'Tidak. Informasi seperti lokasi, tanggal, dan model kamera dibuang dari hasilnya.' },
        { q: 'Kenapa latar transparan menjadi putih?', a: 'JPG tidak mengenal transparansi. Pilih PNG atau WebP kalau latarnya harus tetap transparan.' },
      ],
    },
    en: {
      steps: [
        'Choose HEIC, WebP, AVIF, PNG, JPG, BMP, or GIF images. You can pick many at once.',
        'Choose JPG, PNG, or WebP, or use a preset such as Send via WhatsApp.',
        'Press Convert, then download images one by one or all at once.',
      ],
      questions: [
        { q: 'Why can’t my laptop open iPhone photos?', a: 'An iPhone saves photos as HEIC, which not every program supports yet. Turn them into JPG here.' },
        { q: 'Does the photo keep its location?', a: 'No. Details such as location, date, and camera model are left out of the result.' },
        { q: 'Why did the transparent background turn white?', a: 'JPG has no transparency. Choose PNG or WebP if the background has to stay transparent.' },
      ],
    },
  },
  'image-compressor': {
    id: {
      steps: [
        'Pilih foto JPG, PNG, WebP, atau HEIC. Boleh banyak sekaligus.',
        'Pilih preset, atau tentukan batas per foto, misalnya < 300 KB.',
        'Tekan Kompres, bandingkan ukurannya, lalu unduh.',
      ],
      questions: [
        { q: 'Bagaimana supaya foto di bawah 200 KB atau 300 KB?', a: 'Pilih Batas ukuran per foto. Kualitas diturunkan dulu, lalu ukuran piksel, sampai fotonya muat.' },
        { q: 'Apakah fotonya jadi buram?', a: 'Preset Balanced hampir tidak terlihat bedanya. Batas yang sangat kecil pada foto besar akan mengurangi ketajaman, jadi simpan foto aslinya.' },
      ],
    },
    en: {
      steps: [
        'Choose JPG, PNG, WebP, or HEIC photos. You can pick many at once.',
        'Choose a preset, or set a limit per photo such as < 300 KB.',
        'Press Compress, compare the sizes, then download.',
      ],
      questions: [
        { q: 'How do I get a photo below 200 KB or 300 KB?', a: 'Set the size limit per photo. The quality is lowered first, then the pixel size, until the photo fits.' },
        { q: 'Will my photo look blurry?', a: 'With the Balanced preset you can hardly see a difference. A very low limit on a large photo costs sharpness, so keep the original.' },
      ],
    },
  },
  'video-compressor': {
    id: {
      steps: [
        'Pilih satu video MP4, MOV, WebM, atau MKV.',
        'Pilih preset. Status / Chat WA menargetkan hasil di bawah 16 MB.',
        'Tekan Kompres Video ke MP4, tunggu sampai selesai, lalu unduh.',
      ],
      questions: [
        { q: 'Kenapa prosesnya lama?', a: 'Video diolah oleh prosesor perangkatmu, bukan server. Pakai laptop untuk video panjang, dan biarkan tab ini tetap terbuka.' },
        { q: 'Berapa ukuran video terbesar?', a: 'Sekitar 2 GB di laptop dan 512 MB di HP.' },
        { q: 'Kenapa perlu mengunduh sesuatu dulu?', a: 'Mesin video sekitar 33 MB diunduh sekali saat kamu memilih video pertama. Setelah itu tersimpan di browser.' },
      ],
    },
    en: {
      steps: [
        'Choose one MP4, MOV, WebM, or MKV video.',
        'Choose a preset. WA Status / Chat aims for a result below 16 MB.',
        'Press Compress Video to MP4, wait until it is done, then download.',
      ],
      questions: [
        { q: 'Why does it take a while?', a: 'The processor of your device does the work, not a server. Use a laptop for long videos, and keep this tab open.' },
        { q: 'What is the largest video I can use?', a: 'About 2 GB on a laptop and 512 MB on a phone.' },
        { q: 'Why does it download something first?', a: 'The video engine of about 33 MB is downloaded once, when you choose your first video. After that it stays in your browser.' },
      ],
    },
  },
  'sr-image': {
    id: {
      steps: [
        'Pilih satu foto, ilustrasi, atau tangkapan layar.',
        'Pilih levelnya: 1 paling cepat, 2 seimbang, 3 paling detail untuk foto buram.',
        'Tekan Upscale, geser perbandingan sebelum dan sesudah, lalu unduh.',
      ],
      questions: [
        { q: 'Apakah foto yang sangat buram bisa jadi tajam?', a: 'Tidak selalu. AI menebak detail yang hilang, jadi wajah kecil dan tulisan buram bisa tetap salah. Jangan pakai hasilnya sebagai bukti.' },
        { q: 'Level mana yang sebaiknya dipilih?', a: 'Mulai dari Level 2. Pakai Level 3 untuk foto lama atau buram, dan Level 1 kalau perangkatmu lambat.' },
        { q: 'Apakah foto dikirim ke server AI?', a: 'Tidak. Modelnya diunduh sekali ke browser dan berjalan di perangkatmu.' },
      ],
    },
    en: {
      steps: [
        'Choose one photo, illustration, or screenshot.',
        'Choose a level: 1 is the fastest, 2 is balanced, 3 brings out the most detail in blurry photos.',
        'Press Upscale, slide between before and after, then download.',
      ],
      questions: [
        { q: 'Can a very blurry photo become sharp?', a: 'Not always. The AI guesses missing detail, so small faces and blurry text can still be wrong. Do not use the result as evidence.' },
        { q: 'Which level should I choose?', a: 'Start with Level 2. Use Level 3 for old or blurry photos, and Level 1 if your device is slow.' },
        { q: 'Is my photo sent to an AI server?', a: 'No. The model is downloaded once to your browser and runs on your device.' },
      ],
    },
  },
  'sr-video': {
    id: {
      steps: [
        'Pilih satu video pendek, maksimal 120 MB di laptop atau 40 MB di HP.',
        'Pilih levelnya. Level 1 cocok untuk kebanyakan video, Level 2 dan 3 memakai AI untuk klip yang sangat pendek.',
        'Tekan Upscale Video, tunggu sampai selesai, lalu unduh.',
      ],
      questions: [
        { q: 'Berapa panjang video untuk level AI?', a: 'Di laptop sampai 15 detik di Level 2 dan 10 detik di Level 3. Di HP 10 dan 6 detik. Batasnya pendek karena tiap gambar dalam video diolah satu per satu.' },
        { q: 'Kenapa hasilnya tidak setajam video asli resolusi tinggi?', a: 'Detail yang tidak terekam tidak bisa dikembalikan. Tool ini membuat gambar lebih besar dan tepinya lebih jelas.' },
      ],
    },
    en: {
      steps: [
        'Choose one short video, up to 120 MB on a laptop or 40 MB on a phone.',
        'Choose a level. Level 1 suits most videos; Levels 2 and 3 use AI for very short clips.',
        'Press Upscale Video, wait until it is done, then download.',
      ],
      questions: [
        { q: 'How long can a video be for the AI levels?', a: 'On a laptop, up to 15 seconds on Level 2 and 10 seconds on Level 3. On a phone, 10 and 6 seconds. The limits are short because every frame is processed on its own.' },
        { q: 'Why is it not as sharp as a real high-resolution video?', a: 'Detail that was never recorded cannot be brought back. This tool makes the picture larger and its edges clearer.' },
      ],
    },
  },
  'net-speedtest': {
    id: {
      steps: [
        'Baca penjelasannya, lalu izinkan JunNet menghubungi server uji. Lokasi boleh ditolak.',
        'Tekan Mulai Speedtest untuk mengukur ping, unduh, dan unggah.',
        'Tekan Uji Latensi DoH untuk membandingkan penyedia DNS.',
      ],
      questions: [
        { q: 'Kenapa hasilnya berbeda dari aplikasi speedtest lain?', a: 'Tiap aplikasi memakai server dan cara ukur yang berbeda. Ulangi beberapa kali di dekat router, dan tutup unduhan lain.' },
        { q: 'Apakah tes ini menghabiskan kuota?', a: 'Ya, karena data benar-benar diunduh dan diunggah. Pakai Wi-Fi kalau kuotamu terbatas.' },
        { q: 'Data apa yang dikirim?', a: 'Hanya data uji ke Cloudflare dan penyedia DNS. Hasilnya dihitung di perangkatmu dan tidak dikirim ke JunTools.' },
      ],
    },
    en: {
      steps: [
        'Read the explanation, then allow JunNet to contact test servers. You can refuse the location.',
        'Press Start Speedtest to measure ping, download, and upload.',
        'Press Test DoH Latency to compare DNS providers.',
      ],
      questions: [
        { q: 'Why do other speed tests show different results?', a: 'Each one uses its own servers and method. Repeat the test a few times near your router, with other downloads closed.' },
        { q: 'Does this test use mobile data?', a: 'Yes, because it really downloads and uploads data. Use Wi-Fi if your data plan is limited.' },
        { q: 'What data is sent?', a: 'Only test data, to Cloudflare and the DNS providers. The results are worked out on your device and not sent to JunTools.' },
      ],
    },
  },
  'net-optimizer': {
    id: {
      steps: [
        'Izinkan JunNet, lalu pilih jenis jaringan dan perangkatmu.',
        'Terapkan preset yang disarankan, atau atur DNS dan MTU sendiri.',
        'Salin atau unduh skripnya, baca isinya, lalu jalankan di komputermu.',
      ],
      questions: [
        { q: 'Apakah JunTools mengubah pengaturan jaringanku?', a: 'Tidak. Situs web tidak bisa melakukannya. JunTools hanya menyusun skrip yang kamu jalankan sendiri.' },
        { q: 'Bagaimana cara mengembalikannya?', a: 'Perintah untuk mengembalikan semua perubahan ada di bagian akhir skrip.' },
        { q: 'Apakah ganti DNS membuat internet lebih cepat?', a: 'DNS yang lebih dekat membuat situs mulai terbuka lebih cepat, tetapi tidak menambah kecepatan unduh dari penyedia internetmu.' },
      ],
    },
    en: {
      steps: [
        'Allow JunNet, then choose your type of network and device.',
        'Apply the suggested preset, or set DNS and MTU yourself.',
        'Copy or download the script, read it, then run it on your computer.',
      ],
      questions: [
        { q: 'Does JunTools change my network settings?', a: 'No. A website cannot do that. JunTools only writes a script that you run yourself.' },
        { q: 'How do I undo it?', a: 'The commands that undo every change are at the end of the script.' },
        { q: 'Does another DNS make the internet faster?', a: 'A closer DNS server lets sites start loading sooner, but it does not raise the download speed of your provider.' },
      ],
    },
  },
  'net-inspector': {
    id: {
      steps: [
        'Izinkan JunNet untuk membuka kalkulator dan pemeriksa privasi.',
        'Tulis alamat seperti 192.168.1.0/24 untuk melihat rentang, jumlah host, dan bentuk binernya.',
        'Lihat informasi yang bisa dibaca situs dari browsermu, atau tekan Cek WebRTC Lokal.',
      ],
      questions: [
        { q: 'Apa arti /24 di belakang alamat IP?', a: 'Itu jumlah bit untuk nama jaringan. /24 berarti 256 alamat, dan 254 di antaranya bisa dipakai perangkat.' },
        { q: 'Apakah alamat yang kutulis dikirim?', a: 'Tidak. Kalkulatornya berjalan sepenuhnya di browser. Hanya pemeriksaan TLS yang menghubungi Cloudflare, dan hanya saat tombolnya ditekan.' },
      ],
    },
    en: {
      steps: [
        'Allow JunNet to open the calculator and the privacy check.',
        'Write an address such as 192.168.1.0/24 to see its range, number of hosts, and binary form.',
        'See what websites can read from your browser, or press Check Local WebRTC.',
      ],
      questions: [
        { q: 'What does /24 after an IP address mean?', a: 'It is the number of bits that name the network. /24 means 256 addresses, of which devices can use 254.' },
        { q: 'Are the addresses I type sent anywhere?', a: 'No. The calculator runs entirely in your browser. Only the TLS check contacts Cloudflare, and only when you press its button.' },
      ],
    },
  },
  'video-to-mp3': {
    id: {
      steps: [
        'Pilih video, voice note WhatsApp, atau rekaman suara.',
        'Pilih kualitas MP3. Buka Opsi Lanjutan untuk memotong durasi atau memilih M4A dan WAV.',
        'Tekan Ubah ke MP3, dengarkan, lalu unduh.',
      ],
      questions: [
        { q: 'Kualitas mana yang sebaiknya dipilih?', a: 'Jernih (192 kbps) cocok untuk musik. Untuk rekaman suara, Standar (128 kbps) sudah cukup dan filenya lebih kecil.' },
        { q: 'Bisa untuk membuat ringtone?', a: 'Bisa. Isi waktu mulai dan selesai di Opsi Lanjutan, misalnya 0:15 sampai 0:40.' },
        { q: 'Kenapa videoku ditolak?', a: 'Videonya mungkin tidak punya suara, rusak, atau formatnya tidak didukung. Pesan di layar menjelaskan yang mana.' },
      ],
    },
    en: {
      steps: [
        'Choose a video, a WhatsApp voice note, or a sound recording.',
        'Choose the MP3 quality. Open Advanced Options to trim it or to get M4A or WAV.',
        'Press Convert to MP3, listen to it, then download.',
      ],
      questions: [
        { q: 'Which quality should I choose?', a: 'Clear (192 kbps) suits music. For speech, Standard (128 kbps) is enough and gives a smaller file.' },
        { q: 'Can I make a ringtone?', a: 'Yes. Enter a start and end time in Advanced Options, for example 0:15 to 0:40.' },
        { q: 'Why was my video refused?', a: 'It may have no sound, be damaged, or use a format that is not supported. The message on screen tells you which.' },
      ],
    },
  },
  'media-downloader': {
    id: {
      steps: [
        'Tempel link dari tombol Bagikan di YouTube, Instagram, TikTok, atau Facebook.',
        'Pilih MP4 atau MP3 dan kualitasnya. Kirim WA / iPhone paling mudah diputar di mana saja.',
        'Salin perintahnya dan tempel di terminal laptop atau Termux. Videonya masuk ke folder Downloads.',
      ],
      questions: [
        { q: 'Kenapa harus memakai terminal?', a: 'Browser tidak diizinkan mengambil video dari situs lain. Karena itu komputermu yang mengunduh lewat yt-dlp, program gratis tanpa iklan yang dipasang sekali.' },
        { q: 'Apa yang harus dilakukan kalau unduhan gagal?', a: 'Perbarui yt-dlp dulu, karena situs video sering berubah. Perintahnya ada di bagian cara pasang.' },
        { q: 'Apakah link-ku dikirim ke JunTools?', a: 'Tidak. Link diperiksa di browsermu. Unduh hanya video yang kamu punya izinnya.' },
      ],
    },
    en: {
      steps: [
        'Paste the link from the Share button of YouTube, Instagram, TikTok, or Facebook.',
        'Choose MP4 or MP3 and the quality. WhatsApp / iPhone plays almost anywhere.',
        'Copy the command and paste it into a terminal on your laptop or into Termux. The video goes to your Downloads folder.',
      ],
      questions: [
        { q: 'Why do I need a terminal?', a: 'Browsers may not fetch videos from other sites. So your computer downloads them with yt-dlp, a free program without ads that you install once.' },
        { q: 'What if a download fails?', a: 'Update yt-dlp first, because video sites change often. The command is in the section on installing it.' },
        { q: 'Is my link sent to JunTools?', a: 'No. The link is checked in your browser. Only download videos you have permission for.' },
      ],
    },
  },
}
