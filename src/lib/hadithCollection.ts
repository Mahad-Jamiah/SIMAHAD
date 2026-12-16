/**
 * Kumpulan hadits shahih (riwayat Al-Bukhari dan/atau Muslim) untuk beranda.
 * Teks Arab dan terjemahan sebaiknya ditinjau ustadz/Musyrif sebelum ditambah atau diubah.
 */
export interface HadithEntry {
  arabic: string;
  translation: string;
  source: string;
}

export const HADITH_COLLECTION: readonly HadithEntry[] = [
  {
    arabic: 'مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ',
    translation: 'Barang siapa menempuh jalan untuk mencari ilmu, Allah mudahkan baginya jalan menuju surga.',
    source: 'HR. Muslim no. 2699',
  },
  {
    arabic: 'مَنْ يُرِدِ اللَّهُ بِهِ خَيْرًا يُفَقِّهْهُ فِي الدِّينِ',
    translation: 'Barang siapa dikehendaki Allah kebaikan, Allah pahamkan ia dalam urusan agama.',
    source: 'HR. Al-Bukhari no. 71 dan Muslim no. 1037',
  },
  {
    arabic: 'خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ',
    translation: "Sebaik-baik kalian adalah orang yang mempelajari Al-Qur'an dan mengajarkannya.",
    source: 'HR. Al-Bukhari no. 5027',
  },
  {
    arabic:
      'إِذَا مَاتَ الْإِنْسَانُ انْقَطَعَ عَنْهُ عَمَلُهُ إِلَّا مِنْ ثَلَاثَةٍ: إِلَّا مِنْ صَدَقَةٍ جَارِيَةٍ، أَوْ عِلْمٍ يُنْتَفَعُ بِهِ، أَوْ وَلَدٍ صَالِحٍ يَدْعُو لَهُ',
    translation:
      'Apabila manusia wafat, terputuslah amalnya kecuali dari tiga perkara: sedekah jariyah, ilmu yang bermanfaat, atau anak saleh yang mendoakannya.',
    source: 'HR. Muslim no. 1631',
  },
  {
    arabic: 'صَلَاةُ الْجَمَاعَةِ أَفْضَلُ مِنْ صَلَاةِ الْفَذِّ بِسَبْعٍ وَعِشْرِينَ دَرَجَةً',
    translation: 'Salat berjamaah lebih utama daripada salat sendirian dengan dua puluh tujuh derajat.',
    source: 'HR. Al-Bukhari no. 645 dan Muslim no. 650 (lafaz Muslim)',
  },
  {
    arabic: 'مَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الْآخِرِ فَلْيَقُلْ خَيْرًا أَوْ لِيَصْمُتْ',
    translation: 'Barang siapa beriman kepada Allah dan hari akhir, hendaklah ia berkata baik atau diam.',
    source: 'HR. Al-Bukhari no. 6018 dan Muslim no. 47',
  },
  {
    arabic: 'لَا يُؤْمِنُ أَحَدُكُمْ حَتَّى يُحِبَّ لِأَخِيهِ مَا يُحِبُّ لِنَفْسِهِ',
    translation: 'Tidak sempurna iman salah seorang di antara kalian hingga ia mencintai untuk saudaranya apa yang ia cintai untuk dirinya sendiri.',
    source: 'HR. Al-Bukhari no. 13 dan Muslim no. 45',
  },
];

/** Indeks hadits hari ini (berganti setiap tengah malam WITA). */
export function hadithIndexForDate(nowMs: number = Date.now()): number {
  const witaDay = Math.floor((nowMs + 8 * 3600 * 1000) / 86400000);
  return ((witaDay % HADITH_COLLECTION.length) + HADITH_COLLECTION.length) % HADITH_COLLECTION.length;
}
