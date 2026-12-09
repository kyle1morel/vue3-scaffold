# Vue 3 Scaffold Frontend

The Vue 3 single-page app: Reka styled to the [BC Design System](https://www2.gov.bc.ca/gov/content/digital/design-system),
Tailwind, Pinia, vue-i18n, and vee-validate with zod for forms.

## Getting Started

Use the Node version in the root [.nvmrc](../.nvmrc), then:

```sh
npm ci
npm run dev
```

The Vite dev server proxies `/api` and `/config` to the backend on `http://localhost:8080`, so start the backend first
(see the root [README](../README.md)). Run the two in separate terminals.

## Scripts

| Script                 | Does                                                                               |
| ---------------------- | ---------------------------------------------------------------------------------- |
| `npm run dev`          | Starts the Vite dev server with hot reload                                         |
| `npm run build`        | Lints, then builds for production into `dist/`                                     |
| `npm run test`         | Type checks and lints, then runs the Vitest suite with coverage                    |
| `npm run lint`         | Type checks, then runs ESLint, `prettier --check` and the unused locale key check  |
| `npm run lint:fix`     | Type checks, then fixes what ESLint can and formats with Prettier                  |
| `npm run typecheck`    | Type checks with `vue-tsc`                                                         |
| `npm run format:tests` | Applies the blank line rules in [TESTING-STANDARDS.md](tests/TESTING-STANDARDS.md) |

ESLint and Prettier cache their results in `node_modules/.cache`, so repeat runs only check changed files. The
pre-commit hook formats and lints staged files on its own.

## Editor

Install the extensions recommended in [.vscode/extensions.json](../.vscode/extensions.json). **Vue - Official**
(`vue.volar`) gives the editor type information for `.vue` files; on the command line, `vue-tsc` does the same.

## Components

| Folder                  | Holds                                                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `src/components/bcds`   | Components named and shaped after the BC Design System, such as `Button`, `TextField` and `Tag`, most built on Reka |
| `src/components/form`   | vee-validate fields: each binds one `bcds` component to a form field with `useField(name)`                          |
| `src/components/common` | Shared app components, such as `CopyToClipboard` and `DataTable` with its `Column`s                                 |
| `src/components/layout` | The page shell: header and its menu, breadcrumb, footer, drawer, confirm dialog and loading indicators              |

Reka stays behind `src/components`, so views only ever use our own components, and Reka could be replaced later
without touching them. ESLint fails any file outside `src/components` that imports `reka-ui`. Colours come from the BC
design tokens' CSS variables, such as `var(--typography-color-primary)`.

`bcds/FieldWrapper.vue` renders the label, description and error message every field shares, and links them to the
control with `aria-describedby`, `aria-required` and `for`. New `bcds` fields should build on it.

## Accessibility

The components target WCAG 2.1 AA. A few BC design tokens fall short of its contrast minimums, so these use a darker
token instead:

| Where                                    | BC token                                   | Contrast | Used instead                                  |
| ---------------------------------------- | ------------------------------------------ | -------- | --------------------------------------------- |
| Text field borders                       | `--surface-color-border-default` `#D8D8D8` | 1.4:1    | `--surface-color-border-medium`               |
| Placeholder text                         | `--typography-color-placeholder` `#9F9D9C` | 2.7:1    | `--typography-color-secondary`                |
| Danger button text on the danger surface | `--typography-color-danger` `#CE3E39`      | 3.8:1    | `--surface-color-primary-danger-button-hover` |

Disabled controls keep BC's `--typography-color-disabled`, as WCAG doesn't set a contrast minimum for them.

Known gaps:

- Contrast and forced colours mode (Windows High Contrast) haven't been checked in a real browser.
- axe runs in the DataTable spec and the view specs, which cover the components those views render; not every `bcds`
  component has a spec of its own.

## API Types

Request and response types come from the backend's OpenAPI document. After changing a backend route or schema, run
`npm run docs:types` in `app/` to regenerate `src/types/api/generated.ts`.

Call the API through `api` in `src/services/apiClient.ts` with the path as the spec writes it. The operation at that
path and method types the path parameters, query and body the call takes and the response it resolves to, so a path,
method or payload the spec doesn't declare won't compile:

```ts
api.get('/submission/{submissionId}', { path: { submissionId } }); // Promise<Submission>
```

To type a payload elsewhere, such as a service's parameter, use the helpers in `src/types/api/openapi.ts`, such as
`RequestBody<'createSubmission'>`, `QueryParams<'listSubmissions'>` and `ResponseBody<'getSubmission'>`, instead of
writing the type by hand.

## Error Handling

`main.ts` sends every error nothing else handled to `showError`, which logs it and shows a toast: Vue's
`app.config.errorHandler` covers component code, and an `unhandledrejection` listener covers promises Vue never sees.

- To give the user a specific message, rethrow the failure as a `UserError`:
  `await deleteSubmission(id).catch(rethrowAs(t('views.submissions.errors.delete')))`.
- Anything else shows a generic "Something went wrong" message.
- A failed API request rejects with an `ApiError` from `@/services`, carrying the response `status` and the API's
  `problem` details. Check for one with `isApiError(e)` rather than `isAxiosError`.
- A 401 renews the session once and retries the request. If the session can't be renewed, the user is sent to log in
  and returned to the page afterwards.
- `await` or `return` promises from hooks and handlers, so Vue sees their failures.
- Only catch an error to recover from it, such as showing a message on the page instead of a toast.

## Standards

- [Localization](src/locales/I18N-STANDARDS.md): how user-facing text is organized in `en-CA.json`
- [Testing](tests/TESTING-STANDARDS.md): how specs are structured and which test utilities to use
