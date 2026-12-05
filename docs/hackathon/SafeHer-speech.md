# SafeHer: team pitch speech

Team SafeHer: Feyruza Dawud, Fewzya Yimam, Hanan Mohammed. About 6 to 7 minutes in total. The same text is in the speaker notes of `SafeHer-team-pitch.pptx`.

| Speaker | Slides |
|---|---|
| Feyruza Dawud | 1, 2, 7 |
| Fewzya Yimam | 3, 4 |
| Hanan Mohammed | 5, 6 |

## 1. Opening

**FEYRUZA DAWUD (about 45 seconds)**

Good morning, judges. We are Team SafeHer: I am Feyruza Dawud, and with me are Fewzya Yimam and Hanan Mohammed.

We built SafeHer for Track 1, reporting gender-based violence and accessing support.

SafeHer is a confidential website, Android app and staff portal. Our promise is simple: tell your story once, and we get you to the right help, safely, and make sure the referral actually happens.

## 2. The problem

**FEYRUZA DAWUD (about 1 minute)**

Imagine a woman in Addis Ababa the morning after she was assaulted. She is often on a shared phone that her abuser can check.

Today she has to retell her story at the health centre, at the police desk, at legal aid. Each time it hurts again, and many women give up.

Time matters too: after sexual violence there are only 72 hours for HIV prevention and emergency contraception, and many women miss that window. Referrals get lost between services and nobody follows up.

This is not rare: 34% of ever-married women in Ethiopia report violence from a husband, according to the 2016 Demographic and Health Survey. And the National GBV Case Management Guideline from September 2025 gives us the referral standard we follow.

Fewzya will show you what we built.

## 3. What SafeHer does

**FEWZYA YIMAM (about 1.5 minutes)**

Thank you, Feyruza. SafeHer does three things.

First: tell your story once. She types or speaks in her own language, in Amharic for example, and our AI guide turns the conversation into one draft report. She checks every answer before anything is sent.

Second: urgent help first. If she is in danger right now, she holds the SOS button for 3 seconds, or presses the power button 3 times, without even unlocking the phone. The phone stays completely silent. It sends an SMS with her location to her trusted contacts, even with no internet, shares a live-tracking link, and makes a silent call so they can hear what is happening. She can cancel within 5 seconds with her PIN, and when she is safe, the alert becomes a draft report so she never has to start over.

And if it is sexual violence in the last 72 hours, the case is marked critical, a countdown appears, and she sees the nearest One-Stop Centre that is open now.

Third: she decides who sees what. She picks health, counselling or legal help, chooses exactly which details each service may see, and tracks every referral in My cases.

## 4. How it works and what works live

**FEWZYA YIMAM (about 1 minute)**

Under the hood, the website is Next.js and the app is Android, both on Supabase with row-level security on every table.

For AI we use a Groq language model for the guide, Addis AI for speech in Amharic and Oromo, and a legal assistant that answers from Ethiopian law and cites the article.

Clinics, NGOs and helplines join through the staff portal or our API.

To be honest about where we are: sign-up, the AI guide, referrals with 72-hour triage, consent per service, My cases, the staff portal, the services map and the silent SOS on Android work today. The legal assistant covers about 30 articles, our translations still need native-speaker review, and the spoken SOS code word is still in beta. iOS, a real USSD short code and a voice line are not built yet.

Hanan will explain how we keep her safe.

## 5. Safety, privacy and responsible AI

**HANAN MOHAMMED (about 1 minute)**

Thank you, Fewzya. Safety came first in every decision.

All our data is synthetic: a seed script creates fictional cases, staff and organisations. No real survivor stories.

We asked: what if her partner picks up the phone? So the app shows up as Notes, there is a Quick Exit button on every screen, it locks after one minute, and we never ask for her email. The SOS makes no sound, no vibration and shows nothing on screen, so the person next to her does not know help is coming. Any danger screen shows police 991 and the free helpline 7711.

Each service sees only the fields she consents to, every view is logged, and she can see who opened her case and delete everything.

For AI: the guide is clearly labelled AI, not a person. It never counsels. Legal answers cite the law or send her to a lawyer. People make every referral decision, not the AI.

## 6. Accessibility and fit for Ethiopia

**HANAN MOHAMMED (about 45 seconds)**

SafeHer has to fit Ethiopia. It works in English, Amharic, Afaan Oromo and Tigrinya, with voice input in Amharic and Oromo for women who prefer to speak.

For basic phones we built a USSD menu, shown today in a simulator. SOS can send an SMS without internet, and the website needs no install.

We use plain language and voice or text input. We are honest that we have not yet run a screen reader test, and we have only tested with demo accounts. Our next step is to sit with women and GBV practitioners and change the safety text based on what they tell us.

Feyruza will close.

## 7. What is next

**FEYRUZA DAWUD (about 45 seconds)**

In the next 30 days: native-speaker review of the safety text, legal review of the answers, a screen reader test, and deployment.

In three months, we want to pilot with one One-Stop Centre in Addis Ababa and its health, counselling and legal partners. Within a year: more regions, iOS, a real USSD code and a voice line, and a safe flow for girls under 18.

What we need: a One-Stop Centre pilot partner, native-speaker and legal reviewers, a USSD short code and hosting support.

We will measure one thing above all: how many critical cases reach health care within 72 hours.

Her safety, our innovation. Thank you. We are happy to take your questions.
