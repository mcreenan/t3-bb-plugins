# Security reference

## Thread storage

The native tools use the calling thread ID. The tools do not accept a target thread ID. Each page has a random ID and a database record for its thread.

The directive uses its enclosing message's thread ID to request the page. The server requires a record that matches both IDs. bb file APIs restrict file access to the selected root on the thread's host.

Images use explicit paths relative to the workspace or thread storage. The plugin checks the image bytes before it embeds them. File extensions do not determine the image type. The plugin does not accept SVG files.

## Preview browser

The preview browser uses a pinned Chrome release. The installer checks the archive size and SHA-256 digest before extraction. The installer rejects path escapes, symbolic links, encrypted entries, and unsupported entry types.

Each browser process uses a fresh profile and Chrome's sandbox. The plugin does not use the user's installed browser. If Chrome cannot start with its sandbox, the preview fails.

The page loads from an in-memory web origin. The browser never loads the page through `file://`. The SOCKS5 proxy checks each resolved address and rejects local addresses and the machine's own addresses. The proxy connects to the checked address to prevent DNS rebinding.

The browser blocks new windows and native dialogs. Main-frame navigation stays on the supplied page. WebRTC controls prevent requests outside the proxy. Cancellation and plugin disposal stop browser processes and remove temporary profiles.

Preview requests can reach public servers. This access can exceed the agent provider's network permissions.

## Reader frame

The frame permits scripts and forms. The frame does not permit same-origin access, popups, native dialogs, or top-level navigation. The page cannot access bb's session or parent document.

The parent accepts link requests only from the matching frame. The frame must have focus, and user activation must be active. Only HTTP and HTTPS links are accepted. bb opens the link with its navigation API.

The page rules control appearance. They are not a security boundary.

The parent copies bb's theme values and loaded font files into the page. It accepts size, link and Escape messages only from the matching frame.

Remote scripts, images, fonts, and requests in the reader frame follow browser policy. The preview proxy does not control the reader's browser traffic. Inline scripts can take keyboard focus. User activation checks cannot prove which link the user intended to open.

The frame uses `srcdoc`. A future bb document CSP that blocks inline scripts can also block the page's scripts.
