# Accessibility

The target for every interface in this project is WCAG 2.2 level AA.

## Requirements

- Every action works with a keyboard and shows a visible focus ring.
- Text contrast is at least 4.5 to 1, and 3 to 1 for large text and controls.
- Status is never shown by colour alone.
- Touch targets are at least 44 by 44 pixels.
- Motion respects `prefers-reduced-motion`.
- Each message is marked with its language so screen readers pronounce it correctly.
- New chat messages are announced through a live region.
- Layouts work at 320 pixels wide and at 200 percent zoom.

## Customer messages

Replies are short, plain and polite, in the customer's own language and script. The Hindi, Tamil and Hinglish wording still needs review by native speakers.

## Status

| Screen | axe scan | 320 pixel reflow | Manual keyboard | Screen reader |
|---|---|---|---|---|
| Rescue board | No violations | No sideways scroll | Not yet | Not yet |
| Parcel view | No violations | No sideways scroll | Not yet | Not yet |
| Customer chat | No violations | No sideways scroll | Not yet | Not yet |
| Insights | No violations | No sideways scroll | Not yet | Not yet |
| Team | No violations | No sideways scroll | Not yet | Not yet |
| System | No violations | No sideways scroll | Not yet | Not yet |

Charts are hidden from assistive technology. The same numbers are given as text: a legend with counts and a table of the daily figures.

Each interface pull request must update this table.

A browser test books a delivery, signs in and reaches the board filter, the insight periods and the team form using the keyboard alone. No person has done a manual keyboard check.

## Reporting a barrier

Open an issue with the label `accessibility`, the page, the assistive technology used and what happened.
