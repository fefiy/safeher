import type { GuideMessage, GuideResponse, Language, Service, UrgencyLevel } from '@/lib/contract';

/**
 * AI help guide (SPEC M2) and report urgency. Pure functions here; the model calls
 * live in the route handlers so these can be unit-tested.
 */

const LANGUAGE_NAME: Record<Language, string> = {
  en: 'English',
  am: 'Amharic (አማርኛ)',
  om: 'Afaan Oromo',
  ti: 'Tigrinya (ትግርኛ)',
};

/** Words that mean "danger right now" in en / am / om / ti. Used before and after the model. */
const DANGER = [
  /\b(kill|killing|murder|knife|gun|weapon|strangl|chok|danger|right now|he is here|coming back|locked me|can't escape|cannot escape)\b/i,
  /ይገድለኛል|ሊገድለኝ|ቢላ|ሽጉጥ|አደጋ ላይ|አሁን እየመጣ|ቆልፎብኛል|አንቆ/,
  /\b(na ajjeesa|ajjeesuuf|billaa|qawwee|balaa keessa|amma dhufaa)\b/i,
  /ክቐትለኒ|ይቐትለኒ|ካራ|ብረት|ኣብ ሓደጋ/,
];

export function signalsDanger(text: string): boolean {
  return DANGER.some((re) => re.test(text));
}

export function guideSystemPrompt(language: Language, services: Service[]): string {
  const list = services
    .slice(0, 12)
    .map((s) => `- id=${s.id} | ${s.category} | ${s.name} | ${s.hours}`)
    .join('\n');
  return `You are the SafeHer help guide for women and girls in Ethiopia who may be facing gender-based violence.
Reply ONLY in ${LANGUAGE_NAME[language]}, in short, calm, simple sentences (max 4 sentences).

Rules:
1. First make sure she is safe: if you don't know yet, gently ask "Are you safe right now?".
2. Any sign of immediate danger (weapon, threat to kill, he is here now, locked in, choking) → tell her to hold the SOS button for 3 seconds, and set showSOS=true.
3. Injury or sexual assault → suggest a health facility or one-stop center (category health).
4. Wants justice or protection → legal aid (legal) and the police women & children unit (protection).
5. Wants to talk → counseling (psychosocial). Wants to leave home → shelter (psychosocial/protection).
6. Never blame her, never question her story, never tell her to stay or to reconcile.
7. You are not a counselor or lawyer: always offer a real person or service from the list.
8. Never ask for her name, phone number or address.

Services near her (use only these ids):
${list || '- (none available)'}

Answer as JSON: {"reply": string, "suggestedServiceIds": string[] (0-3 ids from the list), "showSOS": boolean}`;
}

/** Cleans the model output: valid ids only, SOS forced on when the message signals danger. */
export function finalizeGuide(
  raw: Partial<GuideResponse> | null,
  message: string,
  services: Service[],
  fallbackReply: string,
): GuideResponse {
  const ids = new Set(services.map((s) => s.id));
  const suggested = Array.isArray(raw?.suggestedServiceIds)
    ? raw!.suggestedServiceIds.filter((id): id is string => typeof id === 'string' && ids.has(id)).slice(0, 3)
    : [];
  const danger = signalsDanger(message);
  return {
    reply: typeof raw?.reply === 'string' && raw.reply.trim() ? raw.reply.trim() : fallbackReply,
    suggestedServiceIds: suggested,
    showSOS: danger || raw?.showSOS === true,
  };
}

/** Used when no model is configured or it fails: rule-based routing by keyword. */
export function ruleBasedGuide(message: string, language: Language, services: Service[]): GuideResponse {
  const t = message.toLowerCase();
  const pick = (cat: Service['category']) => services.find((s) => s.category === cat)?.id;
  const ids: Array<string | undefined> = [];
  if (/(hurt|injur|bleed|rape|sexual|hospital|ደም|ተደፈርኩ|ቆስያለሁ|dhukkub|gudeed|ተሃሪመ)/i.test(t)) ids.push(pick('health'));
  if (/(law|court|police|justice|divorce|ፍርድ|ፖሊስ|ሕግ|seera|poolisii)/i.test(t)) ids.push(pick('legal'), pick('protection'));
  if (/(talk|sad|afraid|scared|ፈራሁ|አዝኛለሁ|sodaa|gadda)/i.test(t)) ids.push(pick('psychosocial'));
  if (/(leave|shelter|home|ቤት|ልውጣ|mana|bahuu)/i.test(t)) ids.push(pick('psychosocial'), pick('protection'));
  const suggested = [...new Set(ids.filter((x): x is string => Boolean(x)))].slice(0, 3);
  return {
    reply: FALLBACK_REPLY[language],
    suggestedServiceIds: suggested.length ? suggested : services.slice(0, 2).map((s) => s.id),
    showSOS: signalsDanger(message),
  };
}

export const FALLBACK_REPLY: Record<Language, string> = {
  en: 'I am here with you. Are you safe right now? If you are in danger, hold the SOS button for 3 seconds. These services can help you:',
  am: 'እዚህ ከአንቺ ጋር ነኝ። አሁን ደህና ነሽ? አደጋ ላይ ከሆንሽ የ SOS ቁልፉን ለ3 ሰከንድ ተጭነሽ ያዢ። እነዚህ አገልግሎቶች ሊረዱሽ ይችላሉ፦',
  om: 'Asan si waliin jira. Amma nagaa qabdaa? Yoo balaa keessa jirte, SOS sekoondii 3f qabadhu. Tajaajilonni kun si gargaaruu danda’u:',
  ti: 'ኣብዚ ምሳኺ ኣለኹ። ሕጂ ደሓን ዲኺ? ኣብ ሓደጋ እንተሎኺ SOS ን3 ካልኢት ጸቒጥኪ ሓዝዮ። እዞም ኣገልግሎታት ክሕግዙኺ ይኽእሉ፦',
};

/** Keeps the last few turns, trimmed, so prompts stay small. */
export function trimHistory(history: GuideMessage[] = [], maxTurns = 8): GuideMessage[] {
  return history.slice(-maxTurns).map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));
}

// ---------------------------------------------------------------- urgency

export const URGENCY_PROMPT = `You label the urgency of a confidential gender-based violence report for caseworkers.
high = immediate danger, weapon, threat to kill, sexual assault, serious injury, a child at risk, or happening now.
medium = ongoing abuse or threats without immediate danger.
low = past event, online harassment without threats, or she only wants it recorded.
The report may be in English, Amharic, Afaan Oromo or Tigrinya. Answer as JSON: {"urgency": "high" | "medium" | "low"}`;

export function ruleBasedUrgency(input: { abuseType: string | null; description: string; occurredAt?: string | null }): UrgencyLevel {
  if (signalsDanger(input.description) || input.abuseType === 'sexual') return 'high';
  const ageDays = input.occurredAt ? (Date.now() - new Date(input.occurredAt).getTime()) / 86_400_000 : 0;
  if (input.abuseType === 'physical' && ageDays <= 2) return 'high';
  if (input.abuseType === 'online' || ageDays > 30) return 'low';
  return 'medium';
}

export function parseUrgency(value: unknown): UrgencyLevel | null {
  return value === 'high' || value === 'medium' || value === 'low' ? value : null;
}
