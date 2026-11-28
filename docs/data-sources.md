# Data sources

| Data                                                        | Source                                                  | How it gets here                                                      |
| ----------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------- |
| Resume: roles, dates, highlights, skills                    | Written by the author                                   | Typed by hand in `src/content/resume.ts`                              |
| Pinned projects: name, description, links, language, topics | GitHub GraphQL API, `user.pinnedItems` for `nwangemann` | `npm run pinned` writes `src/content/pinned.json`, which is committed |

The app makes no runtime API calls: what the page shows is what was committed. The GitHub API needs a token even for public data; the script reads it from the `GITHUB_TOKEN` environment variable and stores nothing. If the request fails or the answer has an unexpected shape, the script stops and leaves the file as it was.

A repository that is newly pinned appears after the next refresh. Until it has its own model in the scene, it is shown with a generic one and with tags taken from its language and topics.
