// Customer-facing text for the feedback & reward pages.
// Hindi and Marathi use gender-neutral phrasing. Please have a fluent
// speaker review before launch.

export type Lang = "en" | "hi" | "mr";
export const LANGS: { code: Lang; label: string }[] = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिंदी" },
  { code: "mr", label: "मराठी" },
];

export type LikedKey = "service" | "staff" | "clean" | "value" | "ambience" | "on_time" | "result";
export const LIKED_KEYS: LikedKey[] = ["service", "staff", "clean", "result", "value", "ambience", "on_time"];

type Dict = {
  greeting: string; greetingNoName: string; title: string;
  subtitleReward: string; subtitleNoReward: string; today: string;
  ratingLabel: string; stars: [string, string, string, string, string];
  likedLabel: string; liked: Record<LikedKey, string>;
  commentLabel: string; commentPlaceholder: string;
  micStart: string; micStop: string; micListening: string; micNote: string; micError: string;
  testimonial: string; submit: string; submitting: string; pickRating: string; privacy: string;
  scratchTitle: string; scratchHere: string; tapReveal: string; youWon: string;
  freeItem: string; flatOff: string; percentOff: string;
  minBill: string; maxDiscount: string; requiresCategory: string; nextVisit: string;
  validTill: string; oneReward: string;
  codeLabel: string; showAtCounter: string; copy: string; copied: string;
  saveWhatsApp: string; saveHint: string; waMessage: string; copyLink: string;
  redeemed: string; expired: string; cancelled: string;
  thanksTitle: string; thanksBody: string;
  reviewTitle: string; reviewBodyReward: string; reviewBodyPlain: string;
  helpWrite: string; writeOwn: string; draftNote: string; draftPlaceholder: string;
  copyOpen: string; googleSteps: string; copyFailed: string;
  invalidTitle: string; invalidBody: string; expiredTitle: string; expiredBody: string;
  cancelledTitle: string; cancelledBody: string;
  loading: string; networkError: string; retry: string; genericError: string;
  draftIntro: string; draftLiked: Record<LikedKey, string>;
};

export const T: Record<Lang, Dict> = {
  en: {
    greeting: "Hi {name}!",
    greetingNoName: "Hello!",
    title: "How was your visit?",
    subtitleReward: "Share quick feedback and scratch a thank-you gift.",
    subtitleNoReward: "Your feedback helps us serve you better.",
    today: "Today",
    ratingLabel: "Your rating",
    stars: ["Poor", "Okay", "Good", "Very good", "Excellent"],
    likedLabel: "What did you like? (optional)",
    liked: {
      service: "Great service", staff: "Friendly staff", clean: "Clean & hygienic",
      value: "Good value", ambience: "Relaxing ambience", on_time: "On time", result: "Loved the result",
    },
    commentLabel: "Anything else? (optional)",
    commentPlaceholder: "Type here, or tap Speak",
    micStart: "Speak", micStop: "Stop", micListening: "Listening…",
    micNote: "Voice typing uses your browser's speech service.",
    micError: "Voice typing isn't working right now. Please type instead.",
    testimonial: "Amara may show my comment on its website",
    submit: "Submit feedback", submitting: "Sending…",
    pickRating: "Please choose a rating.",
    privacy: "Your feedback goes only to Amara Beauty Parlour.",
    scratchTitle: "Thank you! Scratch to reveal your gift",
    scratchHere: "Scratch here", tapReveal: "Tap to reveal instead", youWon: "You won",
    freeItem: "Free {item}", flatOff: "₹{value} off", percentOff: "{value}% off",
    minBill: "On a bill of {amount} or more", maxDiscount: "Up to {amount} off",
    requiresCategory: "With any {category} service", nextVisit: "On your next visit",
    validTill: "Valid till {date}", oneReward: "One reward per bill",
    codeLabel: "Your code", showAtCounter: "Show this code at the counter.",
    copy: "Copy", copied: "Copied",
    saveWhatsApp: "Save to my WhatsApp", saveHint: "Send this link to yourself so you don't lose your reward.",
    waMessage: "My Amara Beauty Parlour reward: {title} (code {code}) {link}",
    copyLink: "Copy link",
    redeemed: "Used on {date}", expired: "This reward has expired", cancelled: "This reward is no longer valid",
    thanksTitle: "Thank you for your feedback!", thanksBody: "We read every response.",
    reviewTitle: "Share your experience on Google?",
    reviewBodyReward: "Completely optional — your reward is already saved and doesn't depend on it.",
    reviewBodyPlain: "Completely optional.",
    helpWrite: "Help me write it", writeOwn: "Write in my own words",
    draftNote: "Made only from what you chose above. Change it any way you like.",
    draftPlaceholder: "A few words about your visit",
    copyOpen: "Copy & open Google",
    googleSteps: "On Google, choose your stars, paste the text and tap Post.",
    copyFailed: "Couldn't copy automatically. Please select the text and copy it.",
    invalidTitle: "This link isn't valid", invalidBody: "Please ask at the counter for a new QR code.",
    expiredTitle: "This feedback link has expired", expiredBody: "Please ask at the counter for a new QR code.",
    cancelledTitle: "This bill was cancelled", cancelledBody: "If this is a mistake, please ask at the counter.",
    loading: "Loading…", networkError: "Couldn't connect. Please check your internet and try again.",
    retry: "Try again", genericError: "Something went wrong. Please try again.",
    draftIntro: "I visited Amara Beauty Parlour for {services}.",
    draftLiked: {
      service: "The service was great.", staff: "The staff were friendly.",
      clean: "The salon was clean and hygienic.", value: "Good value for money.",
      ambience: "The ambience was relaxing.", on_time: "Everything was on time.",
      result: "I loved the result.",
    },
  },
  hi: {
    greeting: "नमस्ते {name}!",
    greetingNoName: "नमस्ते!",
    title: "आपकी विज़िट कैसी रही?",
    subtitleReward: "छोटा-सा फ़ीडबैक दें और एक धन्यवाद उपहार स्क्रैच करें।",
    subtitleNoReward: "आपका फ़ीडबैक हमें बेहतर सेवा देने में मदद करता है।",
    today: "आज",
    ratingLabel: "आपकी रेटिंग",
    stars: ["ख़राब", "ठीक-ठाक", "अच्छा", "बहुत अच्छा", "शानदार"],
    likedLabel: "आपको क्या पसंद आया? (वैकल्पिक)",
    liked: {
      service: "बढ़िया सर्विस", staff: "मिलनसार स्टाफ़", clean: "साफ़-सुथरा",
      value: "पैसा वसूल", ambience: "सुकूनभरा माहौल", on_time: "समय पर", result: "नतीजा पसंद आया",
    },
    commentLabel: "और कुछ कहना हो तो लिखें (वैकल्पिक)",
    commentPlaceholder: "यहाँ लिखें, या ‘बोलें’ दबाएँ",
    micStart: "बोलें", micStop: "रोकें", micListening: "सुन रहे हैं…",
    micNote: "वॉइस टाइपिंग आपके ब्राउज़र की स्पीच सेवा का उपयोग करती है।",
    micError: "अभी वॉइस टाइपिंग काम नहीं कर रही। कृपया लिखें।",
    testimonial: "Amara मेरी टिप्पणी अपनी वेबसाइट पर दिखा सकता है",
    submit: "फ़ीडबैक भेजें", submitting: "भेज रहे हैं…",
    pickRating: "कृपया रेटिंग चुनें।",
    privacy: "आपका फ़ीडबैक सिर्फ़ Amara Beauty Parlour तक जाता है।",
    scratchTitle: "धन्यवाद! अपना उपहार देखने के लिए स्क्रैच करें",
    scratchHere: "यहाँ स्क्रैच करें", tapReveal: "स्क्रैच के बजाय टैप करके देखें", youWon: "आपको मिला",
    freeItem: "मुफ़्त {item}", flatOff: "₹{value} की छूट", percentOff: "{value}% छूट",
    minBill: "{amount} या उससे ज़्यादा के बिल पर", maxDiscount: "अधिकतम {amount} की छूट",
    requiresCategory: "किसी भी {category} सर्विस के साथ", nextVisit: "आपकी अगली विज़िट पर",
    validTill: "{date} तक मान्य", oneReward: "एक बिल पर एक ही रिवॉर्ड",
    codeLabel: "आपका कोड", showAtCounter: "यह कोड काउंटर पर दिखाएँ।",
    copy: "कॉपी करें", copied: "कॉपी हो गया",
    saveWhatsApp: "अपने WhatsApp पर सेव करें", saveHint: "यह लिंक ख़ुद को भेज दें, ताकि रिवॉर्ड खो न जाए।",
    waMessage: "Amara Beauty Parlour का मेरा रिवॉर्ड: {title} (कोड {code}) {link}",
    copyLink: "लिंक कॉपी करें",
    redeemed: "{date} को इस्तेमाल हुआ", expired: "यह रिवॉर्ड ख़त्म हो चुका है", cancelled: "यह रिवॉर्ड अब मान्य नहीं है",
    thanksTitle: "आपके फ़ीडबैक के लिए धन्यवाद!", thanksBody: "हम हर जवाब पढ़ते हैं।",
    reviewTitle: "क्या आप Google पर अपना अनुभव शेयर करना चाहेंगे?",
    reviewBodyReward: "यह पूरी तरह वैकल्पिक है — आपका रिवॉर्ड पहले ही सेव हो चुका है और इस पर निर्भर नहीं है।",
    reviewBodyPlain: "यह पूरी तरह वैकल्पिक है।",
    helpWrite: "लिखने में मदद करें", writeOwn: "अपने शब्दों में लिखें",
    draftNote: "यह सिर्फ़ आपके ऊपर चुने गए जवाबों से बना है। जैसे चाहें बदलें।",
    draftPlaceholder: "अपनी विज़िट के बारे में कुछ शब्द",
    copyOpen: "कॉपी करके Google खोलें",
    googleSteps: "Google पर स्टार चुनें, टेक्स्ट पेस्ट करें और Post दबाएँ।",
    copyFailed: "अपने-आप कॉपी नहीं हो सका। कृपया टेक्स्ट चुनकर कॉपी करें।",
    invalidTitle: "यह लिंक मान्य नहीं है", invalidBody: "कृपया काउंटर पर नया QR कोड माँगें।",
    expiredTitle: "यह फ़ीडबैक लिंक ख़त्म हो चुका है", expiredBody: "कृपया काउंटर पर नया QR कोड माँगें।",
    cancelledTitle: "यह बिल रद्द कर दिया गया है", cancelledBody: "अगर यह ग़लती है, तो कृपया काउंटर पर पूछें।",
    loading: "लोड हो रहा है…", networkError: "कनेक्ट नहीं हो पाया। इंटरनेट जाँचें और फिर कोशिश करें।",
    retry: "फिर कोशिश करें", genericError: "कुछ गड़बड़ हो गई। कृपया फिर कोशिश करें।",
    draftIntro: "मैंने Amara Beauty Parlour में {services} करवाया।",
    draftLiked: {
      service: "सर्विस बढ़िया थी।", staff: "स्टाफ़ बहुत मिलनसार था।",
      clean: "पार्लर साफ़-सुथरा था।", value: "दाम के हिसाब से बहुत अच्छा था।",
      ambience: "माहौल सुकूनभरा था।", on_time: "सब कुछ समय पर हुआ।",
      result: "नतीजा मुझे बहुत पसंद आया।",
    },
  },
  mr: {
    greeting: "नमस्कार {name}!",
    greetingNoName: "नमस्कार!",
    title: "तुमची भेट कशी होती?",
    subtitleReward: "थोडक्यात अभिप्राय द्या आणि धन्यवाद भेट स्क्रॅच करा.",
    subtitleNoReward: "तुमचा अभिप्राय आम्हाला अधिक चांगली सेवा देण्यास मदत करतो.",
    today: "आज",
    ratingLabel: "तुमचे रेटिंग",
    stars: ["वाईट", "ठीक", "चांगले", "खूप चांगले", "उत्कृष्ट"],
    likedLabel: "तुम्हाला काय आवडले? (ऐच्छिक)",
    liked: {
      service: "उत्तम सेवा", staff: "प्रेमळ कर्मचारी", clean: "स्वच्छ व नीटनेटके",
      value: "योग्य किंमत", ambience: "आरामदायी वातावरण", on_time: "वेळेवर", result: "परिणाम आवडला",
    },
    commentLabel: "आणखी काही सांगायचे असल्यास लिहा (ऐच्छिक)",
    commentPlaceholder: "इथे लिहा, किंवा ‘बोला’ दाबा",
    micStart: "बोला", micStop: "थांबा", micListening: "ऐकत आहोत…",
    micNote: "व्हॉइस टायपिंग तुमच्या ब्राउझरची स्पीच सेवा वापरते.",
    micError: "आत्ता व्हॉइस टायपिंग चालत नाही. कृपया लिहा.",
    testimonial: "Amara माझी प्रतिक्रिया आपल्या वेबसाइटवर दाखवू शकते",
    submit: "अभिप्राय पाठवा", submitting: "पाठवत आहोत…",
    pickRating: "कृपया रेटिंग निवडा.",
    privacy: "तुमचा अभिप्राय फक्त Amara Beauty Parlour कडेच जातो.",
    scratchTitle: "धन्यवाद! तुमची भेट पाहण्यासाठी स्क्रॅच करा",
    scratchHere: "इथे स्क्रॅच करा", tapReveal: "स्क्रॅचऐवजी टॅप करून पाहा", youWon: "तुम्हाला मिळाले",
    freeItem: "मोफत {item}", flatOff: "₹{value} सूट", percentOff: "{value}% सूट",
    minBill: "{amount} किंवा त्याहून अधिक बिलावर", maxDiscount: "जास्तीत जास्त {amount} सूट",
    requiresCategory: "कोणत्याही {category} सेवेसोबत", nextVisit: "तुमच्या पुढच्या भेटीत",
    validTill: "{date} पर्यंत वैध", oneReward: "एका बिलावर एकच रिवॉर्ड",
    codeLabel: "तुमचा कोड", showAtCounter: "हा कोड काउंटरवर दाखवा.",
    copy: "कॉपी करा", copied: "कॉपी झाले",
    saveWhatsApp: "माझ्या WhatsApp वर सेव्ह करा", saveHint: "हा लिंक स्वतःला पाठवा, म्हणजे रिवॉर्ड हरवणार नाही.",
    waMessage: "Amara Beauty Parlour चे माझे रिवॉर्ड: {title} (कोड {code}) {link}",
    copyLink: "लिंक कॉपी करा",
    redeemed: "{date} रोजी वापरले", expired: "या रिवॉर्डची मुदत संपली आहे", cancelled: "हे रिवॉर्ड आता वैध नाही",
    thanksTitle: "तुमच्या अभिप्रायाबद्दल धन्यवाद!", thanksBody: "आम्ही प्रत्येक प्रतिसाद वाचतो.",
    reviewTitle: "Google वर तुमचा अनुभव शेअर करायचा आहे का?",
    reviewBodyReward: "हे पूर्णपणे ऐच्छिक आहे — तुमचे रिवॉर्ड आधीच सेव्ह झाले आहे आणि त्यावर अवलंबून नाही.",
    reviewBodyPlain: "हे पूर्णपणे ऐच्छिक आहे.",
    helpWrite: "लिहायला मदत करा", writeOwn: "स्वतःच्या शब्दांत लिहा",
    draftNote: "हे फक्त तुम्ही वर निवडलेल्या उत्तरांवरून तयार केले आहे. हवे तसे बदला.",
    draftPlaceholder: "तुमच्या भेटीबद्दल काही शब्द",
    copyOpen: "कॉपी करून Google उघडा",
    googleSteps: "Google वर स्टार निवडा, मजकूर पेस्ट करा आणि Post दाबा.",
    copyFailed: "आपोआप कॉपी झाले नाही. कृपया मजकूर निवडून कॉपी करा.",
    invalidTitle: "हा लिंक वैध नाही", invalidBody: "कृपया काउंटरवर नवीन QR कोड मागा.",
    expiredTitle: "या अभिप्राय लिंकची मुदत संपली आहे", expiredBody: "कृपया काउंटरवर नवीन QR कोड मागा.",
    cancelledTitle: "हे बिल रद्द केले आहे", cancelledBody: "ही चूक असल्यास कृपया काउंटरवर विचारा.",
    loading: "लोड होत आहे…", networkError: "कनेक्ट होऊ शकले नाही. इंटरनेट तपासा आणि पुन्हा प्रयत्न करा.",
    retry: "पुन्हा प्रयत्न करा", genericError: "काहीतरी चुकले. कृपया पुन्हा प्रयत्न करा.",
    draftIntro: "मी Amara Beauty Parlour मध्ये {services} करून घेतले.",
    draftLiked: {
      service: "सेवा उत्तम होती.", staff: "कर्मचारी खूप प्रेमळ होते.",
      clean: "पार्लर स्वच्छ आणि नीटनेटके होते.", value: "किंमत अगदी योग्य होती.",
      ambience: "वातावरण आरामदायी होते.", on_time: "सगळे वेळेवर झाले.",
      result: "परिणाम मला खूप आवडला.",
    },
  },
};

// "{name}" placeholders
export const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

export const LOCALE: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" };
export const SPEECH_LANG: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" };
