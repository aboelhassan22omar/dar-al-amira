export const islamicContent = [
  {
    id: "an-nur-24-31-excerpt",
    kind: "quran" as const,
    arabic: "وَلْيَضْرِبْنَ بِخُمُرِهِنَّ عَلَىٰ جُيُوبِهِنَّ",
    surah: "النور",
    ayah: 31,
    sourceUrl: "https://quran.com/24/31",
    verification: {
      source: "King Fahd Quran Complex text via Quran.com",
      verifiedAt: "2026-09-19",
      excerpt: true,
    },
    usage:
      "Dedicated reflection section only; never promotional, truncated, animated, or over product media.",
  },
  {
    id: "al-ahzab-33-59",
    kind: "quran" as const,
    arabic: "يَـٰٓأَيُّهَا ٱلنَّبِىُّ قُل لِّأَزْوَٰجِكَ وَبَنَاتِكَ وَنِسَآءِ ٱلْمُؤْمِنِينَ يُدْنِينَ عَلَيْهِنَّ مِن جَلَـٰبِيبِهِنَّ ۚ ذَٰلِكَ أَدْنَىٰٓ أَن يُعْرَفْنَ فَلَا يُؤْذَيْنَ ۗ وَكَانَ ٱللَّهُ غَفُورًۭا رَّحِيمًۭا",
    surah: "الأحزاب",
    ayah: 59,
    sourceUrl: "https://quran.com/ar/al-ahzab/59",
    verification: { source: "Quran.com Uthmani text", verifiedAt: "2026-09-19", excerpt: false },
    usage: "Dedicated reflection section only; never commercial or decorative.",
  },
  {
    id: "haya-branch-of-faith",
    kind: "hadith" as const,
    arabic: "الْحَيَاءُ شُعْبَةٌ مِنَ الْإِيمَانِ",
    source: "صحيح البخاري (9)، وصحيح مسلم (35)",
    sourceUrl: "https://dorar.net/h/tmL0bi8T?osoul=1",
    verification: { source: "الدرر السنية — الموسوعة الحديثية", verifiedAt: "2026-09-19", grade: "صحيح" },
    usage: "Dedicated reflection section only; never commercial or decorative.",
  },
] as const;
