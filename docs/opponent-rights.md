# Publishing the 3D opponents

Checked 1 January 2027. This is a reading of public terms for these game assets.
Check any separate workspace agreement and the current terms at release time.

## Prerecorded voices

The recordings in this repository were made with a speech model on the
developer's computer, in voices invented for the game
([recording notes](../scripts/voices/README.md)). The 3D introduction and the
settings say in both languages that the voices are AI-generated. Keep that, and
review new clips before publication.

## Emblems and store listings

The [ceramic inlays](../src/table3d/characters/ceramic/inlays.ts) are designs of
our own. Review the finished characters alongside their model names and provider
icons before publication. Own designs do not establish trademark clearance.

| Opponent | Emblem | The company's rules |
| --- | --- | --- |
| Sol | A single mint ribbon tied in a trefoil knot | [OpenAI](https://openai.com/brand/) cautions against similar logos |
| Claude | A rising sun with seven coral rays above the horizon | [Anthropic](https://www.anthropic.com/legal/trademark-guidelines) calls for prior approval and prohibits alterations to its marks |
| Gemini | Two faceted stars matching the cyan and violet eyes | [Google](https://about.google/brand-resource-center/guidance/) discourages imitation of product icons |

Relay's inlay adapts the three-way split of the in-game
[OpenRouter icon](../src/components/UI/OpenRouterIcon.tsx) with a copper
hub and three illuminated paths. Include both in the listing review.

The [Android notes](android.md) describe a Play Store version that opens
the live site. A [website update](twa-setup.md#10-ongoing-updates) can reach
those players without a new app submission. Since 2027-01-01 the iOS and Android
Capacitor builds carry the 3D table too, with the figures and the voices of this
repository, so the next version of each app shows the emblems. iOS up to 1.0.4 has
only the [portraits](../src/table3d/ui/portraits/). The current crops end above the
chest emblems.

Review the [model picker](../src/components/UI/StartScreen.tsx) and
[score labels](../src/components/UI/AIPlayerLabel.tsx) separately. They use
provider icons even in 2D. Check the portraits and the **AI models** and **Live odds**
screenshots against the version actually submitted. Keep written permissions
with the release records. See [Apple §5.2](https://developer.apple.com/app-store/review/guidelines/#intellectual-property)
and Google Play's [intellectual property](https://support.google.com/googleplay/android-developer/answer/9888072?hl=en)
and [impersonation](https://support.google.com/googleplay/android-developer/answer/9888374?hl=en) policies.
