// Ids shared by server.ts and the app. The app must not import server.ts at runtime (it pulls in node modules).
export const ID = "t3code-inbox";
export const CHANGED = "t3code-inbox.changed";
/** The slot id app.tsx registers its list under. */
export const LIST_SLOT = "inbox";
export const INBOX_PROVIDER = `${ID}/${LIST_SLOT}`;
export const BB_LIST_PROVIDER = "thread-list/thread-list";
