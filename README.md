# GitHub Codespaces ♥️ React

Welcome to your shiny new Codespace running React! We've got everything fired up and running for you to explore React.

You've got a blank canvas to work on from a git perspective as well. There's a single initial commit with the what you're seeing right now - where you go from here is up to you!

Everything you do here is contained within this one codespace. There is no repository on GitHub yet. If and when you’re ready you can click "Publish Branch" and we’ll create your repository and push up your project. If you were just exploring then and have no further need for this code then you can simply delete your codespace and it's gone forever.

This project was bootstrapped for you with [Vite](https://vitejs.dev/).

## Community journeys

The Community Archive and activity archives discover routes from the primary ArcGIS Web Map `fc684cffe014422090d640cbffb97458`. Put route layers inside the Walk, Run, or Cycling group and name them `Activity / Participant Name / Journey Title`. Original case studies and their separate photo layers are associated by their existing Web Map layer IDs; keep those IDs when reorganizing the map. Additional routes are labeled as illustrative prototype contributions.

The archive opens with all routes on the community map. Search and activity filters narrow the journey cards; choosing a card opens that journey's map and documented moments. The full-screen explorer has its own searchable list, activity filters, and basemap selector. Choosing a journey isolates its route and photo layer; returning to the archive retains its search and filter state. The map instance is shared between these views, and alternative appearances use only the basemap from their Web Maps. ArcGIS loading errors are shown in the affected view.

### Case-study asset audit

[`src/community/caseStudyAssets.json`](src/community/caseStudyAssets.json) contains the audited case-study assets and verified timestamps from [`public/Photos/Data/calibrated-journey-assets.json`](public/Photos/Data/calibrated-journey-assets.json). Each entry contains the Vimeo URL, original ArcGIS route GeoJSON, marker features and attachments, and local photographs with EXIF GPS and DateTimeOriginal. ArcGIS marker geometry is in WGS84 (EPSG:4326); GeoJSON route coordinates are longitude, latitude, and any elevation supplied by the source. Photo-to-marker links are based on exact attachment filenames, not proximity. Marker records remain separate from photo coordinates.

Photo capture times are local camera times; `utcOffset` is null where EXIF does not provide OffsetTimeOriginal. Journey pages use the verified video timestamps for the photos and live ArcGIS marker IDs. Playback highlights the most recent timestamp in video order; before the first timestamp no photo or marker is active. The live map and Vimeo player require network access. The snapshot must be refreshed when the source assets change.

On interactive journey maps, the existing marker layer is drawn above the route with opaque white centers, the published activity-colored outlines, and a fixed symbol size across zoom levels. Selected markers use an outline-colored halo without tinting their centers. No route or marker geometry is changed.

### Internal timestamp calibration

Run `npm start` and open `http://localhost:3000/#/internal/timestamp-calibration`. This unlinked tool is available only in the Vite development build; it is not an authentication mechanism, so do not expose the development server publicly.

The tool starts from the verified inventory or previously saved browser progress. Select a journey and photo, use the Vimeo controls to find its moment, and revise the current time if needed. Progress is stored in this browser's local storage, not synchronized between browsers or devices. Storage failures or changed video/map associations are reported rather than silently overwriting saved work. Export downloads the complete inventory with verified timestamps on each photo and associated ArcGIS marker. A new export does not automatically update the site's source data: validate it and update both the public export and the source inventory together.

## Available Scripts

In the project directory, you can run:

### `npm start`

We've already run this for you in the `Codespaces: server` terminal window below. If you need to stop the server for any reason you can just run `npm start` again to bring it back online.

Runs the app in the development mode.\
Open [http://localhost:3000/](http://localhost:3000/) in the built-in Simple Browser (`Cmd/Ctrl + Shift + P > Simple Browser: Show`) to view your running application.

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
