# Domain language

A page is one HTML document with its styles, scripts, and embedded images.

A preview executes a page in the private headless browser and returns a screenshot, content height, and console messages.

A render is a page saved in thread storage. A render belongs to one thread and has a random ID.

A directive is the `::t3-html` block in an assistant message. The directive shows a render in an isolated frame, as part of the reply.

Full screen is the enlarged view of a render. It uses the same frame, so the page keeps its state.

Page rules are the limits that keep a page looking like the thread. The plugin checks them at publication and enforces them again when it shows the render.

Own colors is the exception to the page rules' colors and fonts, for mockups and colors the user asked for.

Publication saves a render and returns its directive. Publication works without a preview.
