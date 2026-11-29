import type { Language } from '@/lib/contract';

/**
 * Server SMS texts in the user's language. Short on purpose: Ge'ez-script SMS are
 * split every 70 characters. am/om/ti are drafts for native-speaker review (Track D).
 * Never include her name, phone number or report details.
 */
type Texts = {
  otpPrefix: string;
  contactAdded: (confirmUrl: string) => string;
  /** Same, sent from her own phone, so it can speak in her voice. */
  contactAddedFromPhone: (confirmUrl: string) => string;
  alert: (trackingUrl: string) => string;
  safe: string;
};

export const SMS: Record<Language, Texts> = {
  en: {
    otpPrefix: 'Your SafeHer code is ',
    contactAdded: (u) =>
      `SafeHer: someone you know added you as a trusted emergency contact. Please confirm: ${u}`,
    contactAddedFromPhone: (u) =>
      `SafeHer: I added you as my trusted emergency contact. If I ever send an SOS, please help me. Confirm here: ${u}`,
    alert: (u) => `SafeHer SOS: someone who trusts you needs help. Live location: ${u}`,
    safe: 'SafeHer: she is safe now. The live location link has stopped.',
  },
  am: {
    otpPrefix: 'የ SafeHer ኮድሽ ',
    contactAdded: (u) => `SafeHer፦ የምታውቁት ሰው የታመነ የአደጋ ጊዜ ሰው አድርጎ መዝግቦዎታል። እባክዎ ያረጋግጡ፦ ${u}`,
    contactAddedFromPhone: (u) =>
      `SafeHer፦ የታመነ የአደጋ ጊዜ ሰዌ አድርጌ መዝግቤሃለሁ። SOS ከላክሁ እባክህ እርዳኝ። እዚህ አረጋግጥ፦ ${u}`,
    alert: (u) => `SafeHer SOS፦ የሚያምንዎት ሰው እርዳታ ይፈልጋል። ቀጥታ ቦታ፦ ${u}`,
    safe: 'SafeHer፦ አሁን ደህና ነች። የቀጥታ ቦታ ሊንኩ ቆሟል።',
  },
  om: {
    otpPrefix: 'Koodiin SafeHer kee ',
    contactAdded: (u) =>
      `SafeHer: namni ati beektu nama amanamaa yeroo balaa godhee si galmeesseera. Maaloo mirkaneessi: ${u}`,
    contactAddedFromPhone: (u) =>
      `SafeHer: nama amanamaa yeroo balaa koo godheen si galmeesseera. Yoo SOS erge, maaloo na gargaari. Asitti mirkaneessi: ${u}`,
    alert: (u) => `SafeHer SOS: namni si amanu gargaarsa barbaada. Bakka yeroo ammaa: ${u}`,
    safe: 'SafeHer: amma nagaan jirti. Liinkiin bakka yeroo ammaa dhaabateera.',
  },
  ti: {
    otpPrefix: 'ናይ SafeHer ኮድኪ ',
    contactAdded: (u) => `SafeHer፦ እትፈልጦ ሰብ ከም እሙን ናይ ሓደጋ ግዜ ሰብ መዝጊቡካ። በጃኻ ኣረጋግጽ፦ ${u}`,
    contactAddedFromPhone: (u) =>
      `SafeHer፦ ከም እሙን ናይ ሓደጋ ግዜ ሰበይ መዝጊበካ ኣለኹ። SOS እንተ ሰዲደ በጃኻ ሓግዘኒ። ኣብዚ ኣረጋግጽ፦ ${u}`,
    alert: (u) => `SafeHer SOS፦ ዝኣምነካ ሰብ ሓገዝ የድልዮ ኣሎ። ቀጥታ ቦታ፦ ${u}`,
    safe: 'SafeHer፦ ሕጂ ደሓን እያ። ሊንክ ቀጥታ ቦታ ደው ኢሉ።',
  },
};
