# Instructions for agents

This is the code for [patrykopilka.me](https://patrykopilka.me), Patryk's personal site.

## Find the work

The roadmap is in the private repo `patrykopilka/patrykopilka-plan`. Read its `AGENTS.md`, then `roadmap.md`. If you can't open it, ask Patryk to paste the task. Don't guess what comes next.

## Get approval

| Change | Approval |
|---|---|
| Typos, broken links, security updates | Can go live once checks pass |
| Everything else, including settings, access and tests | Patryk, before merging |

If a change contradicts the plan, ask Patryk first.

## Make the change

- One change per pull request, on its own branch, with all checks passing.
- Run the checks in the [README](README.md#check-a-change), including the [Chrome tests](docs/validation.md#chrome-interaction-tests) when a page's behavior changes.
- Never skip or weaken a test to make it pass.

## Design and wording

- Keep the current look. Never redesign the home hero, or the black hole and Game of Life screen, even in a draft.
- Keep the page transitions and Earth working.
- Respect the reduced-motion setting and keep the pause buttons. Text and links must work without JavaScript.
- Visitors read "Journal", never "Blog" or "Writing".
- No joke titles on the résumé.
- Don't add a photo, phone number or LinkedIn link. Location is "USA".

## This repo is public

Branches, pull requests and preview links are too.

- Keep commit and pull request text to a few plain lines about what changed.
- Never add secrets, journal drafts, planning notes or details of Patryk's IBM work.
