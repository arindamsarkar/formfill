/* Tiny i18n layer: English + Hindi UI strings. */

const dict = {
  en: {
    eyebrow: "No upload · works offline",
    heroTitle: "Fill any PDF form <em>on your phone.</em>",
    heroLede: "Type into flat forms, tick boxes, add dates and sign with your finger. The file stays in this tab — nothing is sent anywhere.",
    choosePdf: "Choose a PDF",
    dropHint: "or drop a file here",
    chip1: "No upload", chip2: "No account", chip3: "Hindi + English",
    step1: "Open the PDF", step2: "Tap where you want to type", step3: "Save a filled copy",
    recent: "Pick up where you left off",
    footNote: "Made for form-filling the hard way: exam forms, bank KYC, college admissions, government applications.",
    savePdf: "Save PDF",
    toolText: "Text", toolDate: "Date", toolTick: "Tick", toolCross: "Cross", toolSign: "Sign", toolPhoto: "Photo",
    done: "Done", cancel: "Cancel", clear: "Clear", uploadImage: "Upload image",
    signTitle: "Draw your signature", useSignature: "Use signature",
    building: "Building your PDF…",
    placed: "Tap the page to place it",
    saved: "Saved. Check your downloads.",
    opened: "Opened",
    emptyPage: "Nothing here yet. Pick a tool below, then tap the page.",
    deleteField: "Deleted",
    copied: "Duplicated",
    encrypted: "This PDF is password-protected. Unlock it first, then open it here.",
    badPdf: "That file could not be opened as a PDF.",
    tooBig: "That PDF is over 60 MB. Try a smaller file.",
    restored: "Your work was restored.",
    confirmNew: "Close this file? Your work is saved in Recent.",
    unsupported: "That file type is not supported. Use a PDF.",
  },
  hi: {
    eyebrow: "अपलोड नहीं · ऑफ़लाइन चलता है",
    heroTitle: "कोई भी PDF फ़ॉर्म <em>फ़ोन पर भरें।</em>",
    heroLede: "सादे फ़ॉर्म में टाइप करें, बॉक्स पर टिक लगाएँ, तारीख़ डालें और उँगली से हस्ताक्षर करें। फ़ाइल इसी टैब में रहती है — कहीं नहीं भेजी जाती।",
    choosePdf: "PDF चुनें",
    dropHint: "या फ़ाइल यहाँ छोड़ें",
    chip1: "अपलोड नहीं", chip2: "खाता नहीं", chip3: "हिंदी + अंग्रेज़ी",
    step1: "PDF खोलें", step2: "जहाँ टाइप करना है वहाँ टैप करें", step3: "भरी हुई कॉपी सेव करें",
    recent: "जहाँ छोड़ा था वहीं से शुरू करें",
    footNote: "उन फ़ॉर्म के लिए जो आसान नहीं होते: परीक्षा फ़ॉर्म, बैंक KYC, कॉलेज एडमिशन, सरकारी आवेदन।",
    savePdf: "PDF सेव करें",
    toolText: "टेक्स्ट", toolDate: "तारीख़", toolTick: "टिक", toolCross: "क्रॉस", toolSign: "हस्ताक्षर", toolPhoto: "फ़ोटो",
    done: "हो गया", cancel: "रद्द करें", clear: "मिटाएँ", uploadImage: "इमेज अपलोड करें",
    signTitle: "अपना हस्ताक्षर बनाएँ", useSignature: "हस्ताक्षर लगाएँ",
    building: "आपकी PDF बन रही है…",
    placed: "लगाने के लिए पेज पर टैप करें",
    saved: "सेव हो गया। डाउनलोड देखें।",
    opened: "खुल गया",
    emptyPage: "अभी कुछ नहीं है। नीचे टूल चुनें, फिर पेज पर टैप करें।",
    deleteField: "हटा दिया",
    copied: "कॉपी हो गया",
    encrypted: "यह PDF पासवर्ड से सुरक्षित है। पहले अनलॉक करें, फिर यहाँ खोलें।",
    badPdf: "यह फ़ाइल PDF के रूप में नहीं खुल सकी।",
    tooBig: "यह PDF 60 MB से बड़ी है। छोटी फ़ाइल चुनें।",
    restored: "आपका काम बहाल हो गया।",
    confirmNew: "यह फ़ाइल बंद करें? आपका काम Recent में सेव है।",
    unsupported: "यह फ़ाइल टाइप सपोर्टेड नहीं है। PDF चुनें।",
  },
};

let lang = "en";
try { lang = localStorage.getItem("formfill.lang") || "en"; } catch (e) { /* private mode */ }

export function getLang() { return lang; }
export function setLang(next) {
  lang = next === "hi" ? "hi" : "en";
  try { localStorage.setItem("formfill.lang", lang); } catch (e) { /* ignore */ }
  applyI18n();
  document.documentElement.lang = lang;
}
export function t(key) {
  return (dict[lang] && dict[lang][key]) || dict.en[key] || key;
}
export function applyI18n(root = document) {
  root.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  root.querySelectorAll("[data-i18n-html]").forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml);
  });
}
document.documentElement.lang = lang;
