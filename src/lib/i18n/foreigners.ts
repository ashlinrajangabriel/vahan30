/** Text for the page for foreign nationals and OCI cardholders. Register details stay in English, as elsewhere. */
type Persona = { id: string; icon: string; title: string; points: [string, string][] };
type Text = {
  personas: Persona[];
  rentalTitle: string; rentalIntro: string; reg: string; state: string; tryHint: string;
  verdict: { ok: string; warn: string; stop: string }; okTag: string; checkTag: string; problemTag: string;
  driveTitle: string; licence: string; lic: { idp: string; home: string; indian: string }; arrived: string; yes: string; notYet: string; until: string;
  insTitle: string; ins: string[]; ownTitle: string; own: string; sources: string; findOffice: string;
};

const en: Text = {
  personas: [
    { id: "visiting", icon: "globe", title: "Visiting India (under a year)", points: [
      ["Drive with", "Your foreign licence plus an International Driving Permit, for up to one year from arrival. The IDP must come from the country that issued your licence."],
      ["Vehicles", "Rent from a licensed rent-a-cab or rent-a-motorcycle operator. The registration and insurance stay with the operator; check them below before you pay."],
      ["Identity", "Passport and visa. No Aadhaar is needed for anything here."],
      ["Insurance", "Third-party cover is compulsory and is the operator's duty. Ask whether damage to the vehicle itself is covered; insurers may refuse claims if you drive without an IDP."],
    ] },
    { id: "resident", icon: "home", title: "Living in India on a visa", points: [
      ["Drive with", "IDP for the first year; after that, an Indian driving licence (learner's licence, then test) using your passport, visa and address proof."],
      ["Vehicles", "You can buy and register a vehicle in your name. Every service on this portal works for you online."],
      ["Identity", "Passport, visa and FRRO registration, checked against the immigration record. Aadhaar is optional and available after 182 days' stay; it lapses with your visa."],
      ["Keep in mind", "Requests are stopped if your visa or FRRO registration has expired, so renew those first."],
    ] },
    { id: "oci", icon: "users", title: "OCI cardholder", points: [
      ["Drive with", "IDP for the first year; an Indian licence after that, using your OCI card, foreign passport and Indian address proof."],
      ["Vehicles", "You can own, buy, sell and register vehicles like a citizen."],
      ["Identity", "OCI card, checked against the Ministry of Home Affairs record. No FRRO registration needed. If you hold Aadhaar (10-year validity for OCI), it can replace documents for name and address changes."],
      ["Keep in mind", "Keep your address current on the OCI portal and in your profile here."],
    ] },
  ],
  rentalTitle: "Check a rental vehicle", rentalIntro: "Before you pay, check that the vehicle is a licensed rental and its insurance is valid.",
  reg: "Registration number", state: "State", tryHint: "Try TN01RC1111 (licensed), TN01RC2222 (insurance lapsed) or TN01CD4321 (private car).",
  verdict: { ok: "Safe to rent", warn: "Check before renting", stop: "Do not rent" }, okTag: "OK", checkTag: "Check", problemTag: "Problem",
  driveTitle: "Can I drive here?", licence: "Licence you hold",
  lic: { idp: "Foreign licence with an IDP", home: "Foreign licence only", indian: "Indian driving licence" },
  arrived: "Date you arrived in India", yes: "Yes", notYet: "Not yet", until: "until",
  insTitle: "Insurance and accidents",
  ins: [
    "Third-party insurance is compulsory for every vehicle on Indian roads. For a rental it is the operator's; the check above shows whether it is valid today.",
    "Damage to the rental itself is covered only if the operator's policy or your travel insurance includes it. Ask before you sign.",
    "Carry your passport, licence, IDP and the rental agreement. Police may ask for the vehicle's registration and insurance; they are also shown here.",
    "After an accident: call 112, note the other vehicle's number, and tell the operator, who must inform the insurer.",
  ],
  ownTitle: "Bringing your own foreign-registered vehicle",
  own: "Allowed for personal travel under the Non-Transport Vehicles Visiting India Rules, 2022, with its registration (with an English translation), valid insurance for India and customs papers (carnet). It may not carry local passengers or goods.",
  sources: "Sources are central rules and advisories; state practice can differ.", findOffice: "Find your office",
};

const hi: Text = {
  personas: [
    { id: "visiting", icon: "globe", title: "भारत यात्रा (एक साल से कम)", points: [
      ["किससे चलाएँ", "अपना विदेशी लाइसेंस और अंतरराष्ट्रीय ड्राइविंग परमिट (IDP), आगमन से एक साल तक। IDP उसी देश से होना चाहिए जिसने आपका लाइसेंस दिया।"],
      ["वाहन", "लाइसेंसशुदा रेंट-ए-कैब या रेंट-ए-मोटरसाइकिल संचालक से किराये पर लें। पंजीकरण और बीमा संचालक के पास रहते हैं; भुगतान से पहले नीचे जाँचें।"],
      ["पहचान", "पासपोर्ट और वीज़ा। यहाँ किसी काम के लिए आधार नहीं चाहिए।"],
      ["बीमा", "थर्ड-पार्टी बीमा अनिवार्य है और संचालक की ज़िम्मेदारी है। पूछें कि वाहन के नुकसान का कवर है या नहीं; IDP के बिना चलाने पर बीमा दावा ठुकराया जा सकता है।"],
    ] },
    { id: "resident", icon: "home", title: "वीज़ा पर भारत में रहने वाले", points: [
      ["किससे चलाएँ", "पहले साल IDP; उसके बाद भारतीय ड्राइविंग लाइसेंस (लर्नर, फिर परीक्षा), पासपोर्ट, वीज़ा और पते के प्रमाण से।"],
      ["वाहन", "आप अपने नाम पर वाहन खरीद और पंजीकृत कर सकते हैं। इस पोर्टल की हर सेवा आपके लिए ऑनलाइन है।"],
      ["पहचान", "पासपोर्ट, वीज़ा और FRRO पंजीकरण, आप्रवासन रिकॉर्ड से जाँचा गया। आधार वैकल्पिक है, 182 दिन रहने के बाद मिलता है और वीज़ा के साथ समाप्त होता है।"],
      ["ध्यान रखें", "वीज़ा या FRRO पंजीकरण समाप्त होने पर अनुरोध रुक जाते हैं, इसलिए पहले उन्हें नवीनीकृत करें।"],
    ] },
    { id: "oci", icon: "users", title: "OCI कार्डधारक", points: [
      ["किससे चलाएँ", "पहले साल IDP; उसके बाद भारतीय लाइसेंस, OCI कार्ड, विदेशी पासपोर्ट और भारतीय पते के प्रमाण से।"],
      ["वाहन", "आप नागरिक की तरह वाहन रख, खरीद, बेच और पंजीकृत कर सकते हैं।"],
      ["पहचान", "OCI कार्ड, गृह मंत्रालय के रिकॉर्ड से जाँचा गया। FRRO पंजीकरण की ज़रूरत नहीं। आधार हो (OCI के लिए 10 साल मान्य) तो नाम और पते के बदलाव में दस्तावेज़ों की जगह काम आता है।"],
      ["ध्यान रखें", "OCI पोर्टल और यहाँ अपनी प्रोफ़ाइल में पता अद्यतन रखें।"],
    ] },
  ],
  rentalTitle: "किराये का वाहन जाँचें", rentalIntro: "भुगतान से पहले जाँचें कि वाहन लाइसेंसशुदा किराये का है और बीमा मान्य है।",
  reg: "पंजीकरण संख्या", state: "राज्य", tryHint: "आज़माएँ: TN01RC1111 (लाइसेंसशुदा), TN01RC2222 (बीमा समाप्त) या TN01CD4321 (निजी कार)।",
  verdict: { ok: "किराये पर लेना सुरक्षित", warn: "लेने से पहले जाँचें", stop: "किराये पर न लें" }, okTag: "ठीक", checkTag: "जाँचें", problemTag: "समस्या",
  driveTitle: "क्या मैं यहाँ चला सकता हूँ?", licence: "आपका लाइसेंस",
  lic: { idp: "विदेशी लाइसेंस और IDP", home: "केवल विदेशी लाइसेंस", indian: "भारतीय ड्राइविंग लाइसेंस" },
  arrived: "भारत आने की तारीख", yes: "हाँ", notYet: "अभी नहीं", until: "तक",
  insTitle: "बीमा और दुर्घटना",
  ins: [
    "भारतीय सड़कों पर हर वाहन के लिए थर्ड-पार्टी बीमा अनिवार्य है। किराये के वाहन में यह संचालक का होता है; ऊपर की जाँच बताती है कि आज मान्य है या नहीं।",
    "किराये के वाहन का अपना नुकसान तभी कवर होता है जब संचालक की पॉलिसी या आपका यात्रा बीमा उसे शामिल करे। हस्ताक्षर से पहले पूछें।",
    "पासपोर्ट, लाइसेंस, IDP और किराया अनुबंध साथ रखें। पुलिस वाहन का पंजीकरण और बीमा माँग सकती है; वे यहाँ भी दिखते हैं।",
    "दुर्घटना के बाद: 112 पर कॉल करें, दूसरे वाहन का नंबर लिखें और संचालक को बताएँ, जो बीमाकर्ता को सूचित करेगा।",
  ],
  ownTitle: "अपना विदेशी पंजीकृत वाहन लाना",
  own: "गैर-परिवहन वाहन (भारत यात्रा) नियम, 2022 के तहत निजी यात्रा के लिए अनुमति है: पंजीकरण (अंग्रेज़ी अनुवाद सहित), भारत के लिए मान्य बीमा और सीमा शुल्क कागज़ (कार्नेट)। यह स्थानीय यात्री या माल नहीं ले जा सकता।",
  sources: "स्रोत केंद्रीय नियम और परामर्श हैं; राज्यों में व्यवहार अलग हो सकता है।", findOffice: "अपना कार्यालय खोजें",
};

const ta: Text = {
  personas: [
    { id: "visiting", icon: "globe", title: "இந்தியா வருகை (ஓராண்டுக்குள்)", points: [
      ["எதைக் கொண்டு ஓட்டலாம்", "உங்கள் வெளிநாட்டு உரிமமும் சர்வதேச ஓட்டுநர் அனுமதியும் (IDP), வந்த நாளிலிருந்து ஓராண்டு வரை. உரிமம் வழங்கிய நாட்டிலேயே IDP பெற வேண்டும்."],
      ["வாகனங்கள்", "உரிமம் பெற்ற வாடகை கார் அல்லது வாடகை மோட்டார் சைக்கிள் நிறுவனத்திடம் வாடகைக்கு எடுங்கள். பதிவும் காப்பீடும் நிறுவனத்தினுடையவை; பணம் செலுத்தும் முன் கீழே சரிபாருங்கள்."],
      ["அடையாளம்", "கடவுச்சீட்டு, விசா. இங்கு எதற்கும் ஆதார் தேவையில்லை."],
      ["காப்பீடு", "மூன்றாம் தரப்புக் காப்பீடு கட்டாயம்; அது நிறுவனத்தின் பொறுப்பு. வாகனச் சேதத்துக்குக் காப்பீடு உண்டா எனக் கேளுங்கள்; IDP இல்லாமல் ஓட்டினால் கோரிக்கை மறுக்கப்படலாம்."],
    ] },
    { id: "resident", icon: "home", title: "விசாவில் இந்தியாவில் வசிப்பவர்", points: [
      ["எதைக் கொண்டு ஓட்டலாம்", "முதல் ஆண்டு IDP; அதன் பிறகு கடவுச்சீட்டு, விசா, முகவரிச் சான்றுடன் இந்திய ஓட்டுநர் உரிமம் (பழகுநர், பிறகு தேர்வு)."],
      ["வாகனங்கள்", "உங்கள் பெயரில் வாகனம் வாங்கிப் பதிவு செய்யலாம். இந்தத் தளத்தின் எல்லாச் சேவைகளும் உங்களுக்கு ஆன்லைனில் உண்டு."],
      ["அடையாளம்", "கடவுச்சீட்டு, விசா, FRRO பதிவு, குடிவரவுப் பதிவுடன் சரிபார்க்கப்படும். ஆதார் விருப்பத்தேர்வு; 182 நாள் தங்கிய பின் கிடைக்கும், விசாவுடன் முடியும்."],
      ["நினைவில் கொள்ளுங்கள்", "விசா அல்லது FRRO பதிவு காலாவதியானால் கோரிக்கைகள் நிறுத்தப்படும்; முதலில் அவற்றைப் புதுப்பியுங்கள்."],
    ] },
    { id: "oci", icon: "users", title: "OCI அட்டைதாரர்", points: [
      ["எதைக் கொண்டு ஓட்டலாம்", "முதல் ஆண்டு IDP; பிறகு OCI அட்டை, வெளிநாட்டுக் கடவுச்சீட்டு, இந்திய முகவரிச் சான்றுடன் இந்திய உரிமம்."],
      ["வாகனங்கள்", "குடிமகனைப் போலவே வாகனம் வைத்திருக்கலாம், வாங்கலாம், விற்கலாம், பதிவு செய்யலாம்."],
      ["அடையாளம்", "OCI அட்டை, உள்துறை அமைச்சகப் பதிவுடன் சரிபார்க்கப்படும். FRRO பதிவு தேவையில்லை. ஆதார் இருந்தால் (OCI-க்கு 10 ஆண்டு செல்லும்) பெயர், முகவரி மாற்றங்களுக்கு ஆவணங்களுக்குப் பதிலாகப் பயன்படும்."],
      ["நினைவில் கொள்ளுங்கள்", "OCI தளத்திலும் இங்குள்ள சுயவிவரத்திலும் முகவரியைப் புதுப்பித்து வையுங்கள்."],
    ] },
  ],
  rentalTitle: "வாடகை வாகனத்தைச் சரிபாருங்கள்", rentalIntro: "பணம் செலுத்தும் முன், வாகனம் உரிமம் பெற்ற வாடகை வாகனமா, காப்பீடு செல்லுபடியா எனப் பாருங்கள்.",
  reg: "பதிவு எண்", state: "மாநிலம்", tryHint: "முயலுங்கள்: TN01RC1111 (உரிமம் உண்டு), TN01RC2222 (காப்பீடு காலாவதி), TN01CD4321 (தனியார் கார்).",
  verdict: { ok: "வாடகைக்கு எடுக்கலாம்", warn: "எடுக்கும் முன் சரிபாருங்கள்", stop: "வாடகைக்கு எடுக்க வேண்டாம்" }, okTag: "சரி", checkTag: "சரிபார்", problemTag: "சிக்கல்",
  driveTitle: "நான் இங்கு ஓட்டலாமா?", licence: "உங்களிடம் உள்ள உரிமம்",
  lic: { idp: "வெளிநாட்டு உரிமம் + IDP", home: "வெளிநாட்டு உரிமம் மட்டும்", indian: "இந்திய ஓட்டுநர் உரிமம்" },
  arrived: "இந்தியா வந்த தேதி", yes: "ஆம்", notYet: "இன்னும் இல்லை", until: "வரை",
  insTitle: "காப்பீடும் விபத்தும்",
  ins: [
    "இந்தியச் சாலைகளில் எல்லா வாகனங்களுக்கும் மூன்றாம் தரப்புக் காப்பீடு கட்டாயம். வாடகை வாகனத்துக்கு அது நிறுவனத்தினுடையது; இன்று செல்லுமா என மேலே உள்ள சோதனை காட்டும்.",
    "வாடகை வாகனத்தின் சேதம், நிறுவனத்தின் பாலிசி அல்லது உங்கள் பயணக் காப்பீட்டில் இருந்தால் மட்டுமே ஈடுசெய்யப்படும். கையெழுத்திடும் முன் கேளுங்கள்.",
    "கடவுச்சீட்டு, உரிமம், IDP, வாடகை ஒப்பந்தம் வைத்திருங்கள். காவல்துறை வாகனப் பதிவையும் காப்பீட்டையும் கேட்கலாம்; அவை இங்கும் தெரியும்.",
    "விபத்துக்குப் பின்: 112-ஐ அழையுங்கள், மற்ற வாகன எண்ணைக் குறித்துக்கொள்ளுங்கள், நிறுவனத்திடம் சொல்லுங்கள்; அவர்கள் காப்பீட்டாளருக்குத் தெரிவிப்பர்.",
  ],
  ownTitle: "உங்கள் வெளிநாட்டுப் பதிவு வாகனத்தைக் கொண்டுவருதல்",
  own: "போக்குவரத்து அல்லாத வாகனங்கள் (இந்தியா வருகை) விதிகள், 2022-இன் கீழ் சொந்தப் பயணத்துக்கு அனுமதி: பதிவு (ஆங்கில மொழிபெயர்ப்புடன்), இந்தியாவுக்குச் செல்லும் காப்பீடு, சுங்க ஆவணம் (கார்னெட்). உள்ளூர்ப் பயணிகளையோ சரக்கையோ ஏற்றக்கூடாது.",
  sources: "ஆதாரங்கள் மத்திய விதிகளும் அறிவுறுத்தல்களும்; மாநில நடைமுறை மாறுபடலாம்.", findOffice: "உங்கள் அலுவலகத்தைக் கண்டறியுங்கள்",
};

export const foreignersText = (locale: string): Text => (locale === "hi" ? hi : locale === "ta" ? ta : en);
