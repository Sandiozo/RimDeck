## RimDeck 1.3.1

### Fixes
- **Community rules load again.** Since a recent update to the "Use This Instead" replacements list, RimDeck on RimWorld 1.7 showed "Could not load community rules", and the Update button under Settings → Community rules said "Update failed". The rules and replacement suggestions were then left out of the problem checks. One entry in that list gives a mod id as a number, which RimDeck didn't expect. Odd entries like this are now tidied up when the list is read, so they can't stop the checks.
- **Clearer error messages.** If checking your mods against the rules or updating the rule databases fails, the message now says why.
