export interface Phrase {
  en: string
  ja: string
  romaji: string
}

export interface PhraseGroup {
  key: string
  label: string
  icon: string
  phrases: Phrase[]
}

export const PHRASES: PhraseGroup[] = [
  {
    key: 'basics',
    label: 'Basics',
    icon: '👋',
    phrases: [
      { en: 'Hello', ja: 'こんにちは', romaji: 'Konnichiwa' },
      { en: 'Good morning', ja: 'おはようございます', romaji: 'Ohayō gozaimasu' },
      { en: 'Good evening', ja: 'こんばんは', romaji: 'Konbanwa' },
      { en: 'Thank you', ja: 'ありがとうございます', romaji: 'Arigatō gozaimasu' },
      { en: 'Excuse me / Sorry', ja: 'すみません', romaji: 'Sumimasen' },
      { en: "I'm sorry", ja: 'ごめんなさい', romaji: 'Gomennasai' },
      { en: 'Yes', ja: 'はい', romaji: 'Hai' },
      { en: 'No', ja: 'いいえ', romaji: 'Iie' },
      { en: 'Please', ja: 'お願いします', romaji: 'Onegaishimasu' },
      { en: "It's okay / No thank you", ja: '大丈夫です', romaji: 'Daijōbu desu' },
      { en: "I don't understand", ja: 'わかりません', romaji: 'Wakarimasen' },
      { en: 'Do you speak English?', ja: '英語を話せますか？', romaji: 'Eigo o hanasemasu ka?' },
      { en: 'Again, slowly, please', ja: 'もう一度ゆっくりお願いします', romaji: 'Mō ichido yukkuri onegaishimasu' },
    ],
  },
  {
    key: 'getting',
    label: 'Getting around',
    icon: '🚆',
    phrases: [
      { en: 'Where is the station?', ja: '駅はどこですか？', romaji: 'Eki wa doko desu ka?' },
      { en: 'Where is the toilet?', ja: 'トイレはどこですか？', romaji: 'Toire wa doko desu ka?' },
      { en: 'Where is the exit?', ja: '出口はどこですか？', romaji: 'Deguchi wa doko desu ka?' },
      { en: 'One ticket to Kyoto, please', ja: '京都まで一枚お願いします', romaji: 'Kyōto made ichimai onegaishimasu' },
      { en: 'Which platform for Tokyo?', ja: '東京行きは何番線ですか？', romaji: 'Tōkyō-yuki wa nan-ban-sen desu ka?' },
      { en: 'Does this train go to Shinjuku?', ja: 'この電車は新宿に行きますか？', romaji: 'Kono densha wa Shinjuku ni ikimasu ka?' },
      { en: 'What time is the last train?', ja: '終電は何時ですか？', romaji: 'Shūden wa nanji desu ka?' },
      { en: 'Please take me to this address', ja: 'この住所までお願いします', romaji: 'Kono jūsho made onegaishimasu' },
      { en: 'Please stop here', ja: 'ここで止めてください', romaji: 'Koko de tomete kudasai' },
      { en: 'How much is it?', ja: 'いくらですか？', romaji: 'Ikura desu ka?' },
      { en: "I'm lost", ja: '道に迷いました', romaji: 'Michi ni mayoimashita' },
      { en: 'Is it far?', ja: '遠いですか？', romaji: 'Tōi desu ka?' },
    ],
  },
  {
    key: 'eating',
    label: 'Eating',
    icon: '🍜',
    phrases: [
      { en: 'Two people', ja: '二人です', romaji: 'Futari desu' },
      { en: 'Menu, please', ja: 'メニューをお願いします', romaji: 'Menyū o onegaishimasu' },
      { en: 'Do you have an English menu?', ja: '英語のメニューはありますか？', romaji: 'Eigo no menyū wa arimasu ka?' },
      { en: 'What do you recommend?', ja: 'おすすめは何ですか？', romaji: 'Osusume wa nan desu ka?' },
      { en: 'This one, please', ja: 'これをください', romaji: 'Kore o kudasai' },
      { en: 'Water, please', ja: 'お水をください', romaji: 'Omizu o kudasai' },
      { en: 'One more beer, please', ja: 'ビールをもう一杯お願いします', romaji: 'Bīru o mō ippai onegaishimasu' },
      { en: 'Is this spicy?', ja: '辛いですか？', romaji: 'Karai desu ka?' },
      { en: "I'm vegetarian", ja: '私はベジタリアンです', romaji: 'Watashi wa bejitarian desu' },
      { en: "I can't eat pork", ja: '豚肉は食べられません', romaji: 'Butaniku wa taberaremasen' },
      { en: "I'm allergic to nuts", ja: 'ナッツアレルギーがあります', romaji: 'Nattsu arerugī ga arimasu' },
      { en: 'Cheers!', ja: '乾杯！', romaji: 'Kanpai!' },
      { en: 'Before eating', ja: 'いただきます', romaji: 'Itadakimasu' },
      { en: 'That was delicious', ja: 'ごちそうさまでした', romaji: 'Gochisōsama deshita' },
      { en: 'Check, please', ja: 'お会計をお願いします', romaji: 'Okaikei o onegaishimasu' },
    ],
  },
  {
    key: 'hotel',
    label: 'Hotel',
    icon: '🛏️',
    phrases: [
      { en: 'I have a reservation', ja: '予約しています', romaji: 'Yoyaku shite imasu' },
      { en: 'Check-in, please', ja: 'チェックインお願いします', romaji: 'Chekkuin onegaishimasu' },
      { en: 'What time is check-out?', ja: 'チェックアウトは何時ですか？', romaji: 'Chekkuauto wa nanji desu ka?' },
      { en: 'Can you hold my luggage?', ja: '荷物を預かってもらえますか？', romaji: 'Nimotsu o azukatte moraemasu ka?' },
      { en: 'Can you send this luggage to my next hotel?', ja: 'この荷物を次のホテルに送ってもらえますか？', romaji: 'Kono nimotsu o tsugi no hoteru ni okutte moraemasu ka?' },
      { en: "What's the Wi-Fi password?", ja: 'Wi-Fiのパスワードを教えてください', romaji: 'Wai-fai no pasuwādo o oshiete kudasai' },
      { en: 'Could I have an extra towel?', ja: 'タオルをもう一枚いただけますか？', romaji: 'Taoru o mō ichimai itadakemasu ka?' },
    ],
  },
  {
    key: 'shopping',
    label: 'Shopping',
    icon: '🛍️',
    phrases: [
      { en: 'How much is this?', ja: 'これはいくらですか？', romaji: 'Kore wa ikura desu ka?' },
      { en: 'Just looking', ja: '見ているだけです', romaji: 'Miteiru dake desu' },
      { en: 'Can I try this on?', ja: '試着してもいいですか？', romaji: 'Shichaku shite mo ii desu ka?' },
      { en: 'Do you have a bigger size?', ja: 'もっと大きいサイズはありますか？', romaji: 'Motto ōkii saizu wa arimasu ka?' },
      { en: 'Tax-free, please', ja: '免税をお願いします', romaji: 'Menzei o onegaishimasu' },
      { en: 'Can I pay by card?', ja: 'カードで払えますか？', romaji: 'Kādo de haraemasu ka?' },
      { en: "I'll take this", ja: 'これをください', romaji: 'Kore o kudasai' },
      { en: 'No bag needed', ja: '袋は大丈夫です', romaji: 'Fukuro wa daijōbu desu' },
    ],
  },
  {
    key: 'cars',
    label: 'Cars',
    icon: '🏎️',
    phrases: [
      { en: 'Where is the nearest parking area?', ja: '最寄りのパーキングエリアはどこですか？', romaji: 'Moyori no pākingu eria wa doko desu ka?' },
      { en: 'Regular, fill it up, please', ja: 'レギュラー満タンでお願いします', romaji: 'Regyurā mantan de onegaishimasu' },
      { en: 'That is an amazing car', ja: 'かっこいい車ですね', romaji: 'Kakkoii kuruma desu ne' },
      { en: 'May I take a photo?', ja: '写真を撮ってもいいですか？', romaji: 'Shashin o totte mo ii desu ka?' },
    ],
  },
  {
    key: 'help',
    label: 'Help',
    icon: '🆘',
    phrases: [
      { en: 'Help!', ja: '助けて！', romaji: 'Tasukete!' },
      { en: 'Please call an ambulance', ja: '救急車を呼んでください', romaji: 'Kyūkyūsha o yonde kudasai' },
      { en: 'Please call the police', ja: '警察を呼んでください', romaji: 'Keisatsu o yonde kudasai' },
      { en: 'I need a doctor', ja: '医者が必要です', romaji: 'Isha ga hitsuyō desu' },
      { en: "I don't feel well", ja: '具合が悪いです', romaji: 'Guai ga warui desu' },
      { en: 'Where is the pharmacy?', ja: '薬局はどこですか？', romaji: 'Yakkyoku wa doko desu ka?' },
      { en: 'I lost my passport', ja: 'パスポートをなくしました', romaji: 'Pasupōto o nakushimashita' },
      { en: 'I lost my phone', ja: '携帯電話をなくしました', romaji: 'Keitai denwa o nakushimashita' },
    ],
  },
  {
    key: 'numbers',
    label: 'Numbers',
    icon: '🔢',
    phrases: [
      ['1', '一', 'ichi'], ['2', '二', 'ni'], ['3', '三', 'san'], ['4', '四', 'yon (shi)'], ['5', '五', 'go'], ['6', '六', 'roku'], ['7', '七', 'nana (shichi)'], ['8', '八', 'hachi'], ['9', '九', 'kyū (ku)'], ['10', '十', 'jū'], ['100', '百', 'hyaku'], ['1,000', '千', 'sen'], ['10,000', '万', 'man'],
    ].map(([en, ja, romaji]) => ({ en, ja, romaji })),
  },
]

export const EMERGENCY = [
  { number: '110', label: 'Police' },
  { number: '119', label: 'Ambulance and fire' },
]
