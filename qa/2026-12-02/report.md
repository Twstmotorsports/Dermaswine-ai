# DermaSwine AI end-to-end test report

**Test date** December 2, 2026 (Singapore time)  
**Checkout** Current working tree based on `39807cb`, including existing local changes  
**Result** 23 passed, 1 failed across 24 browser checks. The original photo disappears when an uploaded screening is reopened from History after a reload.

**Fix retest** All 27 Chrome regression checks passed after the change. An uploaded photo reopened from History with bytes identical to the original PNG, its thumbnail loaded, and deleting the screening removed the stored photo. The retest used controlled inference responses. Older records with expired image URLs retain their details and show the visual reference when the original photo is unavailable.

## Confirmed defect

**High severity — Uploaded screening photo is lost after a web reload.** The image appeared immediately after screening. After a reload, History reopened the same screening with its classification, confidence, farm, pig, and screening ID intact, but the image area was blank. This prevents users from reviewing the original photo alongside the saved result.

1. In Chrome, enter as a guest and accept screening consent.
2. Upload a PNG through **Scan → Upload Photo**. The test used the app icon and a controlled successful inference response with no annotated image.
3. Verify the photo appears on **Screening Result**.
4. Reload the app, open **History**, and select the saved screening.
5. The result should display the original photo. The result instead displays a blank image area.

The local record retains a `blob:` URI from the original page. History forwards the same URI to Results. A direct fetch of that URI after reload failed. [Gallery upload](../../src/app/(tabs)/detect.js#L288) · [Local screening save](../../src/services/FirebaseService.js#L1257) · [History reopening](../../src/screens/HistoryView.js#L189)

[Photo shown immediately after upload](upload-result.png) · [Blank photo after reopening from History](reopened-result.png)

## Results by workflow

| ID | Workflow and assertion | Result |
| --- | --- | --- |
| 01 | Fresh launch showed all three intro slides and let a guest enter Home. | Pass |
| 02 | Home reopened after reload without repeating onboarding. | Pass |
| 03 | Guided tour opened from More and closed with Skip. | Pass |
| 04 | A guest registered a farm and a linked pig. | Pass |
| 05 | The farm and pig survived a full reload. | Pass |
| 06 | The screening button required consent before exposing the upload controls. | Pass |
| 07 | A simulated inference HTTP 503 showed an error, and retry produced the linked screening result. | Pass |
| 08 | Saved screening metadata survived reload, matched a pig ID search, and opened from History. An unmatched search showed the empty state. | Pass |
| 09 | Analytics counted the saved screening. | Pass |
| 10 | A confirmed screening deletion survived reload. | Pass |
| 11 | A farm rename saved. Confirmed farm deletion removed its linked pig record and survived reload. | Pass |
| 12 | Demo Mode stayed enabled after reload. | Pass |
| 13 | Built-in sample scan produced a labeled demo result without writing to guest screening history. | Pass |
| 14 | Withdrawing consent hid the upload controls and restored the consent gate. | Pass |
| 15 | Contact rejected an empty submission and an invalid email address. | Pass |
| 16 | Sign-in rejected empty credentials. | Pass |
| 17 | The disease library opened the selected condition’s detail screen. | Pass |
| 18 | How It Works rendered, Results without data showed its empty state, and an unknown route showed the not-found screen. | Pass |
| 19 | Camera consent and permissions blocked the preview until access was available. | Pass |
| 20 | A virtual camera produced a live preview after permission was granted. | Pass |
| 21 | The uploaded photo should remain visible in a History result reopened after a full reload. | **Fail** |
| 22 | The actual browser clipboard received the linked pig ID, predicted condition, and preliminary confidence. | Pass |
| 23 | Virtual camera auto-scan received a controlled inference response. Pause and Save worked, and the record appeared in History. | Pass |
| 24 | Live Hugging Face upload, job creation, and result stream all returned HTTP 200. The app displayed its low-confidence message for the non-animal test image. | Pass |

## Environment and coverage

- Expo web export served from localhost. Chrome 158 and Playwright 1.65.1 ran in fresh browser contexts at 390 × 844 and 1440 × 900. Both final runs recorded zero uncaught browser exceptions.
- Positive classifications and the HTTP 503 were controlled Gradio responses. The live check uploaded only the app icon as a non-animal fixture. The reported confidence in the screenshots came from the controlled response.
- Typecheck, web export, and Android JavaScript export passed. Lint reported zero errors and nine import-order warnings in `AnimatedLaunchScreen.js` and `AppDialogHost.js`.
- Native Android and iOS UI, a physical camera, successful Firebase sign-in and registration, cloud data and image storage, and contact delivery remain unverified. Live inference was exercised with one non-animal image, so classification accuracy on swine photos remains unverified.

[Browser results](browser-results.json) · [Live inference result](live-inference-result.json)
