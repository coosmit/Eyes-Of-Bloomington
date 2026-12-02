# GitHub Codespaces ♥️ React

Welcome to your shiny new Codespace running React! We've got everything fired up and running for you to explore React.

You've got a blank canvas to work on from a git perspective as well. There's a single initial commit with the what you're seeing right now - where you go from here is up to you!

Everything you do here is contained within this one codespace. There is no repository on GitHub yet. If and when you’re ready you can click "Publish Branch" and we’ll create your repository and push up your project. If you were just exploring then and have no further need for this code then you can simply delete your codespace and it's gone forever.

This project was bootstrapped for you with [Vite](https://vitejs.dev/).

## Community journeys

The About page (`#/about`) introduces the project and links to the site's existing experiences. The Movement View entry opens the explorer directly at `#/community/explorer?view=movement`.

### Trace

The Trace page (`#/trace`) maps registered Trace Markers on a separate ArcGIS WebMap instance, with journey route layers hidden so the network is represented by numbered activity markers. Marker records, proposed coordinates, journey links, status, and associated photographs are centralized in `src/community/traceMarkers.js`. All current Bloomington locations are proposed demonstrations and none are confirmed installed or available. Each marker has a shareable hash URL such as `#/trace/TRACE-001`, suitable for an NFC sticker when a physical installation exists. Opening the URL does not establish physical proximity. Visitors may self-report discoveries, stored in local storage and shown in My Activity; this prototype does not verify NFC taps.

The Community Archive and activity archives discover routes from the primary ArcGIS Web Map `fc684cffe014422090d640cbffb97458`. Put route layers inside the Walk, Run, or Cycling group and name them `Activity / Participant Name / Journey Title`. Original case studies and their separate photo layers are associated by their existing Web Map layer IDs; keep those IDs when reorganizing the map. Additional routes are labeled as illustrative prototype contributions.

The archive opens with all routes on the community map. Search and activity filters narrow the journey cards; choosing a card opens that journey's map and documented moments. The full-screen explorer has its own searchable list, activity filters, and basemap selector. Choosing a journey isolates its route and photo layer; returning to the archive retains its search and filter state. The map instance is shared between these views, and alternative appearances use only the basemap from their Web Maps. ArcGIS loading errors are shown in the affected view.

Use **Movement View** to replace the basemap with a paper-toned visualization of the same routes. Its controls replace the explorer sidebar content (and dock beside the map on the archive landing page) instead of floating over the map. **Traces** keeps the activity-colored routes. **Movement Density** is a smoothed surface computed from routes resampled every 10 m, so GPX recording frequency does not skew it; each journey contributes at most one unit per place, so the surface reflects distinct journeys. **Shared Corridors** draws segments that journeys within 16 m and a similar bearing share, with stroke width following the number of distinct journeys (repeated passes or coordinates never add a journey). **Convergence** shows clustered nodes where distinct journeys cross, join or leave a corridor (the middle of a continuous corridor produces no markers), sized by the journeys involved and re-clustered as you zoom. Select a node to see its journeys, activity mix and nearby recorded memories, or a corridor to see who shares it, and highlight any contributing journey. Activity filters, a minimum journey-overlap threshold, per-layer intensity and **Reset layers** are in the sidebar. Photo and memory markers are hidden in Movement View, but nearby memories remain available through convergence nodes. Expensive spatial results are cached per journey and per set of journeys. The analysis is an interpretation, not an exact intersection or travel-volume count. Explorer activity filters and journey selection also filter the analysis; archive card filters continue to affect only the cards. Locally shared routes are included when visible. The view can also be used in the explorer and on journey details; **Map View** restores the selected basemap.

Each activity archive also displays the community map filtered to that activity's routes and photo markers.

Your Activity uses a demonstration profile and example case studies; its counts are examples, not real uploads. The personal atlas shows those example routes and markers, with activity filters and links to the featured journeys. Recently viewed journey pages are saved locally in the browser, while older activity-page visits remain separately labeled.

### Import a Journey

Import a GPX track or route (up to 20 MB) from the home navigation or Your Activity. Review the recorded geometry and date, choose a movement type, and add photographs or memories. JPEG EXIF GPS coordinates are placed automatically when available; other photos and memories can be placed or repositioned on the route map. The original GPX, geometry, and photos are stored in IndexedDB; journey metadata is stored in local storage. Saved entries can be reopened from Your Activity on the same browser and device. Clearing browser data removes them.

Contributing is a **local simulation**, not public publishing or synchronization. The preview can remove a chosen number of recorded points from each end; inspect the result because point spacing varies and trimming alone cannot guarantee privacy. Trimmed contributions omit photographs and memories. Untrimmed contributions include placed photographs and their metadata. Editing the private journey does not change an existing contribution until a new preview is confirmed. ArcGIS map services require network access and may receive requests for the area being viewed. Strava, Garmin Connect, and Apple Health are concepts only and do not connect to accounts.

### Connections

The Connections page simulates Field Guide pairing, archive journey transfers, and Strava and Garmin Connect authorization and synchronization. No Bluetooth communication, account login, external authorization, automatic import, or actual data transfer takes place. Connection states, selected case-study journeys, preferences, and the recent activity log are stored in this browser's local storage. Preferences are prototypes and do not run background synchronization. Any future imports would be private by default; community contribution remains a separate action in Import a Journey.

The Field Guide artwork in `FieldGuideImage` in [`src/community/ConnectionComponents.jsx`](src/community/ConnectionComponents.jsx) uses the imported composite image at `public/Photos/Data/Field_Guide_Screen_Composite.png`.

### Case-study asset audit

[`src/community/caseStudyAssets.json`](src/community/caseStudyAssets.json) contains the audited case-study assets and verified timestamps from [`public/Photos/Data/calibrated-journey-assets.json`](public/Photos/Data/calibrated-journey-assets.json). Each entry contains the Vimeo URL, original ArcGIS route GeoJSON, marker features and attachments, and local photographs with EXIF GPS and DateTimeOriginal. ArcGIS marker geometry is in WGS84 (EPSG:4326); GeoJSON route coordinates are longitude, latitude, and any elevation supplied by the source. Photo-to-marker links are based on exact attachment filenames, not proximity. Marker records remain separate from photo coordinates.

Photo capture times are local camera times; `utcOffset` is null where EXIF does not provide OffsetTimeOriginal. Journey pages use the verified video timestamps for the photos and live ArcGIS marker IDs. Playback highlights the most recent timestamp in video order; before the first timestamp no photo or marker is active. The live map and Vimeo player require network access. The snapshot must be refreshed when the source assets change.

On interactive journey maps, the existing marker layer is drawn above the route with opaque white centers, the published activity-colored outlines, and a fixed symbol size across zoom levels. Selected markers appear above the other markers, slightly enlarged with white centers and a translucent activity-colored halo. No route or marker geometry is changed.

Journey maps initially frame the full route and its markers. Use **Reset view** to return to that extent after zooming or panning.

### Internal timestamp calibration

Run `npm start` and open `http://localhost:3000/#/internal/timestamp-calibration`. This unlinked tool is available only in the Vite development build; it is not an authentication mechanism, so do not expose the development server publicly.

The tool starts from the verified inventory or previously saved browser progress. Select a journey and photo, use the Vimeo controls to find its moment, and revise the current time if needed. Progress is stored in this browser's local storage, not synchronized between browsers or devices. Storage failures or changed video/map associations are reported rather than silently overwriting saved work. Export downloads the complete inventory with verified timestamps on each photo and associated ArcGIS marker. A new export does not automatically update the site's source data: validate it and update both the public export and the source inventory together.

## Available Scripts

In the project directory, you can run:

### `npm start`

We've already run this for you in the `Codespaces: server` terminal window below. If you need to stop the server for any reason you can just run `npm start` again to bring it back online.

Runs the app in the development mode.\
Open [http://localhost:3000/](http://localhost:3000/) in the built-in Simple Browser (`Cmd/Ctrl + Shift + P > Simple Browser: Show`) to view your running application.
In Codespaces, you can also open the forwarded Application port (3000) from the Ports tab. The port is private, so sign in to GitHub if prompted.

The page will reload automatically when you make changes.\
You may also see any lint errors in the console.

### `npm test`

Launches the test runner in the interactive watch mode.\
See the section about [running tests](https://facebook.github.io/create-react-app/docs/running-tests) for more information.

### `npm run build`

Builds the app for production to the `build` folder.\
It correctly bundles React in production mode and optimizes the build for the best performance.

The build is minified and the filenames include the hashes.\
Your app is ready to be deployed!

See the section about [deployment](https://facebook.github.io/create-react-app/docs/deployment) for more information.

## Learn More

You can learn more in the [Vite documentation](https://vitejs.dev/guide/).

To learn Vitest, a Vite-native testing framework, go to [Vitest documentation](https://vitest.dev/guide/)

To learn React, check out the [React documentation](https://reactjs.org/).

### Code Splitting

This section has moved here: [https://sambitsahoo.com/blog/vite-code-splitting-that-works.html](https://sambitsahoo.com/blog/vite-code-splitting-that-works.html)

### Analyzing the Bundle Size

This section has moved here: [https://github.com/btd/rollup-plugin-visualizer#rollup-plugin-visualizer](https://github.com/btd/rollup-plugin-visualizer#rollup-plugin-visualizer)

### Making a Progressive Web App

This section has moved here: [https://dev.to/hamdankhan364/simplifying-progressive-web-app-pwa-development-with-vite-a-beginners-guide-38cf](https://dev.to/hamdankhan364/simplifying-progressive-web-app-pwa-development-with-vite-a-beginners-guide-38cf)

### Advanced Configuration

This section has moved here: [https://vitejs.dev/guide/build.html#advanced-base-options](https://vitejs.dev/guide/build.html#advanced-base-options)

### Deployment

This section has moved here: [https://vitejs.dev/guide/build.html](https://vitejs.dev/guide/build.html)

### Troubleshooting

This section has moved here: [https://vitejs.dev/guide/troubleshooting.html](https://vitejs.dev/guide/troubleshooting.html)
