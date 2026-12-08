# Find Opening Hours

Find Opening Hours in websites. This [browser userscript](https://en.wikipedia.org/wiki/Userscript) searches webpages for opening hours and any links that may lead to them. It displays the results in a panel at the top right of the page.

> [!NOTE]
> This script was created with AI.

Example panel for opening hours on a German website

![Example opening-hours results panel](./assets/example-opening-hours.jpg)

### Supported languages

This userscript searches for opening hours in: English, Dutch, German, French, Spanish, Italian, Portuguese, Arabic, Hindi, and Simplified and Traditional Chinese.

Recognition of opening hours varies by language and does not cover all possible ways opening hours can be written.

## Installation

1. Install a userscript manager such as [Tampermonkey](https://www.tampermonkey.net/) or [Greasemonkey](https://en.wikipedia.org/wiki/Greasemonkey).

2. Click this link to install the user script in your browser or continue with step 3.
    - [Click to install this user script](https://github.com/keesiemeijer/find-opening-hours/raw/refs/heads/main/find-opening-hours.user.js?raw=1)
3. Create a new script in userscript the manager.
4. Replace its contents with [find-opening-hours.user.js](./find-opening-hours.user.js), save it, and make sure it is enabled.
5. Create the bookmarklet below to display the results on the webpage.
6. Reload the webpage after installation to have everythng take effect.

### Bookmarklet

This userscript does not scan or show anything until you click a [bookmarklet](https://en.wikipedia.org/wiki/Bookmarklet).

Create a bookmarklet for this userscript by right-clicking the Bookmarks Menu or Bookmarks Toolbar of your browser, select "New Bookmark" then paste the following JavaScript code into the "Location" or "Url" field. Give it a name and click "Save".

```text
   javascript:window.dispatchEvent(new Event('find-opening-hours-bookmarklet:run'));
```

Now, when you click the bookmarks the opening hours panel should appear on the page.

## Using the panel

- **Opening hours on this page:** Click a result to scroll to and highlight it. The script will try to show hidden elements if possible.
- **Mentions:** Text that mentions opening hours but does not contain a recognized time range.
- **Related pages:** Links that may contain opening hours, such as contact, location, and visiting-information pages.
- **Language:** Change the panel's language with the dropdown. The choice is saved by the userscript manager and shared across sites. The script searches a webpage in all supported languages regardless of the selected panel language.

## How matching works

The script looks for recognized time ranges alongside a day or opening-hours phrase, days marked as closed, and statements such as 24-hour or year-round opening. For example, `Monday 9am–5pm` can be a result, but `9am–5pm` alone is not enough to identify opening hours.

Matching uses rules rather than a complete understanding of each language, so results can be missed or unrelated text can be included.

> [!NOTE]
> Always check the original page for missed opening hours or to verify the results found.

The script scans the page when you click the bookmarklet. Content added to the page later may be missed; click the bookmarklet again to scan the current page.

## Testing

Run the tests with Node.js 18 or later:

```sh
node --test find-opening-hours.test.cjs
```

## License

This project is licensed under the [MIT License](./LICENSE).
