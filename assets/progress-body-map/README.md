# Progress body map

| Front | Back |
| --- | --- |
| ![Front view](body-map-front.svg) | ![Back view](body-map-back.svg) |

These standalone SVGs preserve the approved B artwork from [Progress PR #235](https://github.com/effinett/muscle-Motivation/pull/235). The paths and gradients come from [body-map.js](https://github.com/effinett/muscle-Motivation/blob/f39ac37b756d4f6352de9296106b721846996750/body-map.js) and the appearance comes from [body-map.css](https://github.com/effinett/muscle-Motivation/blob/f39ac37b756d4f6352de9296106b721846996750/body-map.css). Neither source specifies an artwork license or credits an external illustrator. The upstream rights remain unverified. This export grants no new license.

Both views use the same transparent frame with space above the original curved crown. Keep the viewBox intact and use contain sizing. Styles are stored as SVG presentation attributes. There are no external dependencies.

For individual highlights, inline the SVG and select a path by ID, such as `#front-left-biceps`. Set its fill and restore the original fill to clear the highlight. Select both sides with `[data-muscle="biceps"]`. Left and right refer to the person shown. The 56 front and 42 back paths marked with `data-muscle` include regions such as knees and feet. The original `data-region` values group shapes by measurement site.
