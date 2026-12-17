# Dropdown Toggle

A package for creating interactive dropdowns. Utilising the GreenSock Animation Platform (GSAP) for smooth animations, this class offers a comprehensive set of features for managing dropdown states and behaviours.

## Installation

Please install a specific tagged version.

```bash
npm install @numiko/dropdown-toggle
```

## Usage

### HTML Structure

The dropdown needs a button and a content panel. The button's `aria-controls` must match the panel's `id`:

```html
<button
  data-js-dropdown
  aria-controls="dropdown-1"
  aria-expanded="false"
  type="button"
>
  Toggle
</button>
<div id="dropdown-1" class="dropdown-panel" aria-hidden="true">
  <!-- Dropdown content -->
</div>
```

Hide the panel with CSS until it's opened, and clip its content while it animates:

```css
.dropdown-panel {
  display: none;
  overflow: hidden;
}
```

To have a dropdown open on load, set `aria-expanded="true"` on its button or pass `openOnLoad: true`.

### Initialisation

Import the class and create a new instance, passing the button (or a CSS selector for it) and an options object. Then call `init()` to set up the dropdown:

```js
import { DropdownToggle } from "@numiko/dropdown-toggle";

const button = document.querySelector("[data-js-dropdown]");
const instance = new DropdownToggle(button, {
  group: "my-group",
  groupMode: "multiple",
});
instance.init();
```

### Group Modes

When using groups, the `groupMode` option controls how dropdowns interact:

- **`multiple`**: Multiple dropdowns can be open at the same time.
- **`single`**: Only one dropdown can be open at a time. Opening one immediately closes others.
- **`single-await`**: Only one dropdown can be open at a time. The next dropdown waits for the current one to finish closing before opening.

`closeOnOutsideClick` isn't supported for dropdowns in a group.

### Opening/Closing All in a Group

Use the static methods to control all dropdowns in a group:

```js
DropdownToggle.openAllInGroup("my-group");
DropdownToggle.closeAllInGroup("my-group");
DropdownToggle.isGroupAllOpen("my-group");
DropdownToggle.isGroupAllClosed("my-group");
```

To keep a Show All/Hide All button in sync, listen for the group change event. It's sent when a dropdown joins its group, opens or closes:

```js
window.addEventListener("DropdownToggle:group-change", (event) => {
  const { group, isAllOpen } = event.detail;
});
```

## API

Visit our [documentation](https://numiko.github.io/dropdown-toggle/) for exhaustive information on the module.

## Tests

End-to-end tests run via [Playwright](https://playwright.dev) against the Vite dev server (started automatically).

```shell
npm test            # run the suite headless
npm run test:ui     # open Playwright's UI runner
npm run test:report # open the last HTML report
```

To watch the tests run in a browser, or step through one with the Playwright Inspector:

```shell
npx playwright test --headed --workers=1  # run the suite in a visible browser, one test at a time
npx playwright test -g "Closing" --headed # only run tests whose name matches
npx playwright test -g "Closing" --debug  # step through tests with the Playwright Inspector
```
