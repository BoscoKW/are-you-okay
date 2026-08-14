import type { Locale } from "@/types/database";

/**
 * Tiny in-house i18n: v1's string set is small enough that pulling in
 * i18next would be more machinery than the app needs. Each string key maps
 * to a plain string with optional {{token}} placeholders, per locale.
 *
 * "yue" is Cantonese, written in Traditional Chinese script with colloquial
 * Cantonese phrasing (not textbook written Mandarin) — this app is used by
 * elderly Cantonese speakers, so it favors how they actually write and
 * speak over "correct" formal Chinese.
 *
 * Elder and family contact each choose their OWN interface language,
 * independently, stored per-device (see src/context/LocaleContext.tsx).
 * There is no single "circle language."
 */

export const SUPPORTED_LOCALES: Locale[] = ["en", "yue"];

export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  yue: "廣東話",
};

type StringKey = keyof typeof en;

const en = {
  // App-wide
  appName: "Are You Okay?",
  tagline: "One tap for you. Peace of mind for the people who care about you.",
  languagePickerLabel: "Language",
  continueButton: "Continue",
  backButton: "Back",
  cancelButton: "Cancel",

  // Role selection (app/index.tsx)
  roleSelectTitle: "Are You Okay?",
  roleSelectSubtitle: "One tap for you. Peace of mind for the people who care about you.",
  roleSelectElder: "I'm checking in",
  roleSelectElderHint: "For the person doing the daily check-in",
  roleSelectFamily: "I'm checking on someone I care about",
  roleSelectFamilyHint: "For the family contact who watches for the check-in",

  // Elder landing / waiting for invite (app/elder/index.tsx)
  elderWaitingTitle: "No check-in set up yet",
  elderWaitingBody:
    "Ask your family member to send you the check-in link. Nothing can start until you open it and say yes.",

  // Family setup — account (app/family/setup/account.tsx)
  setupAccountTitle: "Create your account",
  setupAccountSubtitle: "No password needed — we'll text or email you a link to sign in.",
  setupAccountNameLabel: "Your name",
  setupAccountNamePlaceholder: "How they'll see you referred to, e.g. Priya",
  setupAccountPhoneLabel: "Your phone number",
  setupAccountPhonePlaceholder: "e.g. +1 555 123 4567",
  setupAccountSendLinkButton: "Send me a sign-in code",
  setupAccountCheckMessage: "We texted you a code. Enter it below to continue.",
  setupAccountCodeLabel: "Enter the code we sent you",
  setupAccountCodePlaceholder: "6-digit code",
  setupAccountVerifyButton: "Verify and continue",
  setupAccountResend: "Didn't get it? Send again",

  // Family setup — elder info (app/family/setup/elder-info.tsx)
  setupElderInfoTitle: "Who are you checking in on?",
  setupElderInfoSubtitle: "We'll use this to send them an invite to accept.",
  setupElderInfoNameLabel: "Their name",
  setupElderInfoNamePlaceholder: "e.g. Mom, or Priya",
  setupElderInfoPhoneLabel: "Their phone number",
  setupElderInfoPhonePlaceholder: "e.g. +1 555 987 6543",

  // Family setup — window (app/family/setup/window.tsx)
  setupWindowTitle: "Set a check-in window",
  setupWindowSubtitle: "They'll be able to check in any time between these two times each day.",
  setupWindowStartLabel: "Window opens",
  setupWindowDeadlineLabel: "Check in by",
  setupWindowHelp: "If they miss the deadline, we'll send one reminder, then let you know.",

  // Family setup — review (app/family/setup/review.tsx)
  setupReviewTitle: "Review before you send",
  setupReviewSubtitle: "Nothing is active yet — {{elderName}} has to see and accept this first.",
  setupReviewElderLabel: "Checking in on",
  setupReviewWindowLabel: "Check-in window",
  setupReviewWindowValue: "{{start}} – {{deadline}}",
  setupReviewSendButton: "Send invite",
  setupReviewShareButton: "Share the invite link",
  setupReviewSentTitle: "Invite sent",
  setupReviewSentSubtitle:
    "{{elderName}} will get a message with a link. Nothing happens until they accept it.",
  setupReviewDoneButton: "Done",

  // Elder consent (app/elder/consent/[token].tsx)
  consentTitleGeneric: "Your family wants to check in on you",
  consentBodyGeneric:
    "Each day, you'll tap one button to let them know you're okay. If you don't check in, they'll be notified to check on you.",
  consentAuthTitle: "First, let's confirm it's you",
  consentAuthSubtitle: "We'll text a code to the phone number your family member used to invite you.",
  consentWhatTheySeeGeneric: "What they can see",
  consentDeclineConfirmBodyGeneric: "If you decline, nothing will be set up and no check-ins will be shared with anyone.",
  consentTitle: "{{contactName}} wants to check in on you",
  consentBody:
    "Each day, you'll tap one button to let {{contactName}} know you're okay. " +
    "They'll see when you check in. If you don't check in by {{deadline}}, " +
    "they'll get a call reminder to check on you.",
  consentBodyNoDeadline:
    "Each day, you'll tap one button to let {{contactName}} know you're okay. They'll see when you check in.",
  consentWhatTheySee: "What {{contactName}} can see",
  consentWhatTheySeeBody:
    "Only whether you checked in today, and your check-in times for the last 7 days. Nothing else.",
  consentAcceptButton: "Accept",
  consentAcceptChangeButton: "Accept, but change the time",
  consentDeclineButton: "No thank you",
  consentDeclineConfirmTitle: "Are you sure?",
  consentDeclineConfirmBody:
    "If you decline, nothing will be set up and {{contactName}} won't see any check-ins.",
  consentDeclineConfirmYes: "Yes, decline",
  consentDeclineConfirmGoBack: "Go back",
  consentChangeTimeTitle: "Change your check-in time",
  consentChangeTimeSubtitle: "Pick times that fit your day.",
  consentChangeTimeSaveButton: "Save and accept",
  consentDeclinedTitle: "Okay, nothing was set up",
  consentDeclinedBody: "Nothing has been shared. You're all done here.",
  consentAcceptedTitle: "You're all set",
  consentAcceptedBody: "Come back each day and tap the button to check in.",
  consentAcceptedContinue: "Go to my check-in screen",
  consentNotFoundTitle: "We can't find that invite",
  consentNotFoundBody: "The link might be old or already used. Ask your family member to send a new one.",
  consentExpiredTitle: "This invite has expired",
  consentExpiredBody: "Ask your family member to send you a new one.",
  consentAlreadyArchivedTitle: "This invite is no longer active",
  consentAlreadyArchivedBody: "Ask your family member to send a new one if you'd like to set this up.",
  consentWrongAccountTitle: "This invite doesn't match that number",
  consentWrongAccountBody:
    "Double-check the phone number your family member used to invite you, or ask them to resend the invite.",
  consentTryAnotherNumberButton: "Try a different phone number",
  consentReturnButton: "Return to start",

  // Elder home (app/elder/home.tsx)
  homeGreeting: "Good morning, {{name}}",
  homeGreetingAfternoon: "Good afternoon, {{name}}",
  homeGreetingEvening: "Good evening, {{name}}",
  homeCheckInButton: "I'M OKAY",
  homeCheckInBeforeText: "Check in before {{deadline}}",
  homeCheckedInText: "You're checked in for today",
  homeUndoLink: "Tap here if this was a mistake",
  homeUndoConfirmTitle: "Undo today's check-in?",
  homeUndoConfirmYes: "Yes, undo it",
  homeUndoConfirmNo: "No, keep it",
  homeUndoneText: "Okay, that's undone. Tap the button whenever you're ready.",

  // Family dashboard (app/family/dashboard.tsx)
  dashboardTitle: "{{elderName}}'s check-ins",
  dashboardLastCheckIn: "Last checked in: {{time}}",
  dashboardLastCheckInNever: "No check-in yet",
  dashboardHistoryTitle: "Last 7 days",
  dashboardCallButton: "Call {{name}}",
  dashboardResolveButton: "Confirmed okay by phone",
  dashboardResolveConfirmTitle: "Mark today as okay?",
  dashboardResolveConfirmBody:
    "Only do this if you've actually spoken with {{name}} and confirmed they're okay.",
  dashboardResolveConfirmYes: "Yes, mark okay",
  dashboardResolvedText: "Marked okay by phone at {{time}}",
  dashboardWaitingTitle: "Waiting for {{elderName}} to accept",
  dashboardWaitingBody: "Nothing is active yet. We'll let you know as soon as they respond.",
  dashboardDeclinedTitle: "{{elderName}} said no thanks",
  dashboardDeclinedBody: "They chose not to set this up. You're welcome to reach out to them directly.",
  dashboardNoCircleTitle: "No one set up yet",
  dashboardNoCircleBody: "Start by adding the person you want to check in on.",
  dashboardStartSetupButton: "Set up a check-in",

  // Status badge (src/components/StatusBadge.tsx)
  statusCheckedIn: "Checked in",
  statusDueSoon: "Due soon",
  statusOverdue: "Overdue",
  statusUnresolved: "Needs a call",

  // Misc / errors
  errorGeneric: "Something went wrong. Please try again.",
  errorRequired: "This is required.",
};

const yue: Record<StringKey, string> = {
  // App-wide
  appName: "你還好嗎？",
  tagline: "你一按，佢哋放心。",
  languagePickerLabel: "語言",
  continueButton: "繼續",
  backButton: "返回",
  cancelButton: "取消",

  // Role selection
  roleSelectTitle: "你還好嗎？",
  roleSelectSubtitle: "你一按，佢哋放心。",
  roleSelectElder: "我要報平安",
  roleSelectElderHint: "俾每日要報平安嘅人用",
  roleSelectFamily: "我想睇住屋企人",
  roleSelectFamilyHint: "俾負責睇住報平安嘅家人用",

  // Elder landing / waiting for invite
  elderWaitingTitle: "重未設定報平安",
  elderWaitingBody: "叫屋企人傳個報平安連結俾你，撳開個連結、話得先可以開始㗎。",

  // Family setup — account
  setupAccountTitle: "開個帳戶",
  setupAccountSubtitle: "唔使密碼，我哋會發個驗證碼俾你，輸入就得。",
  setupAccountNameLabel: "你個名",
  setupAccountNamePlaceholder: "佢哋會見到嘅稱呼，例如：Priya",
  setupAccountPhoneLabel: "你嘅電話號碼",
  setupAccountPhonePlaceholder: "例如：+852 9123 4567",
  setupAccountSendLinkButton: "傳個驗證碼俾我",
  setupAccountCheckMessage: "我哋傳咗個驗證碼去你部電話，輸入落去就得。",
  setupAccountCodeLabel: "輸入我哋傳俾你嘅驗證碼",
  setupAccountCodePlaceholder: "6位數字",
  setupAccountVerifyButton: "驗證同繼續",
  setupAccountResend: "冇收到？再傳一次",

  // Family setup — elder info
  setupElderInfoTitle: "你想睇住邊個？",
  setupElderInfoSubtitle: "我哋會傳個邀請俾佢，等佢確認。",
  setupElderInfoNameLabel: "佢嘅名",
  setupElderInfoNamePlaceholder: "例如：媽咪、阿爸",
  setupElderInfoPhoneLabel: "佢嘅電話號碼",
  setupElderInfoPhonePlaceholder: "例如：+852 9876 5432",

  // Family setup — window
  setupWindowTitle: "揀報平安嘅時間",
  setupWindowSubtitle: "呢段時間入面，佢隨時都可以撳個掣報平安。",
  setupWindowStartLabel: "幾點開始",
  setupWindowDeadlineLabel: "最遲幾點要報",
  setupWindowHelp: "如果佢遲咗，我哋會提醒佢一次，仲遲嘅話就通知你。",

  // Family setup — review
  setupReviewTitle: "傳出去之前，睇清楚啲",
  setupReviewSubtitle: "而家仲未開始㗎，要等{{elderName}}睇過同答應先得。",
  setupReviewElderLabel: "睇住緊",
  setupReviewWindowLabel: "報平安時間",
  setupReviewWindowValue: "{{start}} 至 {{deadline}}",
  setupReviewSendButton: "傳邀請",
  setupReviewShareButton: "分享邀請連結",
  setupReviewSentTitle: "邀請傳咗喇",
  setupReviewSentSubtitle: "{{elderName}}會收到個連結，佢確認咗先會開始㗎。",
  setupReviewDoneButton: "完成",

  // Elder consent
  consentTitleGeneric: "屋企人想每日睇下你",
  consentBodyGeneric: "每日你只需要撳一下個掣，話俾佢哋知你冇事。如果你冇撳，佢哋會收到通知，睇下你點。",
  consentAuthTitle: "首先，確認下係咪你本人",
  consentAuthSubtitle: "我哋會傳個驗證碼去屋企人邀請你嗰個電話號碼。",
  consentWhatTheySeeGeneric: "佢哋會睇到啲乜嘢",
  consentDeclineConfirmBodyGeneric: "如果你話唔要，咩都唔會設定，冇任何報平安資料會分享俾人。",
  consentTitle: "{{contactName}}想睇住你報平安",
  consentBody:
    "每日你只需要撳一下個掣，話俾{{contactName}}知你冇事。" +
    "你幾時撳咗，佢都會睇到。如果過咗{{deadline}}你仲未撳，" +
    "佢就會打電話嚟睇下你點。",
  consentBodyNoDeadline:
    "每日你只需要撳一下個掣，話俾{{contactName}}知你冇事。你幾時撳咗，佢都會睇到。",
  consentWhatTheySee: "{{contactName}}會睇到啲乜嘢",
  consentWhatTheySeeBody: "只係今日你有冇撳咗，同埋過去7日嘅報平安時間。第啲乜都睇唔到。",
  consentAcceptButton: "答應",
  consentAcceptChangeButton: "答應，不過想改時間",
  consentDeclineButton: "唔使喇，多謝",
  consentDeclineConfirmTitle: "諗清楚未？",
  consentDeclineConfirmBody: "如果你話唔要，咩都唔會設定，{{contactName}}都唔會睇到你報平安。",
  consentDeclineConfirmYes: "係，唔要喇",
  consentDeclineConfirmGoBack: "返去先",
  consentChangeTimeTitle: "改返個報平安時間",
  consentChangeTimeSubtitle: "揀返啱你日常生活嘅時間。",
  consentChangeTimeSaveButton: "儲存同答應",
  consentDeclinedTitle: "好嘅，咩都冇設定",
  consentDeclinedBody: "咩都未分享過，呢度搞掂晒喇。",
  consentAcceptedTitle: "搞掂喇",
  consentAcceptedBody: "記得每日返嚟撳個掣報平安啊。",
  consentAcceptedContinue: "去我嘅報平安畫面",
  consentNotFoundTitle: "搵唔到呢個邀請",
  consentNotFoundBody: "個連結可能舊咗或者已經用咗，叫屋企人再傳過一個俾你。",
  consentExpiredTitle: "個邀請已經過期",
  consentExpiredBody: "叫屋企人再傳個新嘅俾你。",
  consentAlreadyArchivedTitle: "個邀請已經唔生效喇",
  consentAlreadyArchivedBody: "如果你想再設定，叫屋企人再傳過一個俾你。",
  consentWrongAccountTitle: "呢個邀請同呢個電話號碼唔夾",
  consentWrongAccountBody: "睇清楚屋企人用嚟邀請你嗰個電話號碼，或者叫佢哋再傳過一個俾你。",
  consentTryAnotherNumberButton: "換過個電話號碼試下",
  consentReturnButton: "返去首頁",

  // Elder home
  homeGreeting: "早晨，{{name}}",
  homeGreetingAfternoon: "午安，{{name}}",
  homeGreetingEvening: "夜晚好，{{name}}",
  homeCheckInButton: "我好好",
  homeCheckInBeforeText: "記得喺{{deadline}}之前報平安",
  homeCheckedInText: "今日已經報咗平安",
  homeUndoLink: "撳錯嘅話，撳呢度",
  homeUndoConfirmTitle: "要取消今日嘅報平安？",
  homeUndoConfirmYes: "係，取消佢",
  homeUndoConfirmNo: "唔使，keep住佢",
  homeUndoneText: "好，取消咗喇。你準備好幾時都可以再撳。",

  // Family dashboard
  dashboardTitle: "{{elderName}}嘅報平安",
  dashboardLastCheckIn: "上次報平安：{{time}}",
  dashboardLastCheckInNever: "重未報過平安",
  dashboardHistoryTitle: "過去7日",
  dashboardCallButton: "打俾{{name}}",
  dashboardResolveButton: "打過電話，確認冇事",
  dashboardResolveConfirmTitle: "標記今日冇事？",
  dashboardResolveConfirmBody: "要真係打咗電話俾{{name}}，同確認過佢冇事先好撳呢個。",
  dashboardResolveConfirmYes: "係，標記冇事",
  dashboardResolvedText: "{{time}}已經電話確認冇事",
  dashboardWaitingTitle: "等緊{{elderName}}答應",
  dashboardWaitingBody: "而家仲未開始㗎，佢一答應我哋就話俾你知。",
  dashboardDeclinedTitle: "{{elderName}}話唔要喇",
  dashboardDeclinedBody: "佢揀咗唔設定呢個，你可以自己直接搵佢。",
  dashboardNoCircleTitle: "重未設定過",
  dashboardNoCircleBody: "加返個你想睇住嘅人，開始設定。",
  dashboardStartSetupButton: "設定報平安",

  // Status badge
  statusCheckedIn: "已報平安",
  statusDueSoon: "就快到時間",
  statusOverdue: "遲咗喇",
  statusUnresolved: "要打電話睇下",

  // Misc / errors
  errorGeneric: "出咗啲問題，唔該再試一次。",
  errorRequired: "呢欄要填。",
};

export const dictionaries: Record<Locale, Record<StringKey, string>> = { en, yue };

/**
 * Resolves a string key for a locale, substituting {{token}} placeholders.
 * Falls back to English if a key is somehow missing for the locale.
 */
export function translate(
  locale: Locale,
  key: StringKey,
  params?: Record<string, string | number>
): string {
  const template = dictionaries[locale]?.[key] ?? dictionaries.en[key] ?? key;
  if (!params) return template;
  return Object.entries(params).reduce(
    (result, [token, value]) => result.split(`{{${token}}}`).join(String(value)),
    template
  );
}

export type { StringKey };
