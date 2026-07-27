export const FEEDBACK_EMAIL = "shenxyalex@gmail.com";

function feedbackMailto(subject: string, body: string) {
  return `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export const FEEDBACK_MAILTO = feedbackMailto(
  "[H1B Compass] Feedback",
  "Share a bug, feature request, or other feedback:\n\nPage URL:\nBrowser / device:\n",
);

export const BUG_REPORT_MAILTO = feedbackMailto(
  "[H1B Compass] Bug report",
  "Please describe what happened:\n\nPage URL:\nBrowser / device:\nSteps to reproduce:\nExpected result:\nActual result:\n",
);

export const FEATURE_REQUEST_MAILTO = feedbackMailto(
  "[H1B Compass] Feature request",
  "What would you like H1B Compass to do?\n\nWho would this help?\n",
);
