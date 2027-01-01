# Review and export

Use `lint` for detailed findings. `preview` renders the active page, a `pageId` or a `nodeId`. Choose one target. The report includes the actual dimensions, renderer and SHA-256. With `includeImage:true`, the thumbnail is a PNG data URL. Large images get a separate small render. Check the final export at full size for clipping, spacing and text wrap.

```js
return await tools.bleed.plan_export({
  file: "revision.bleed", nodeId: frame, output: "revision.png",
  renderer: "browser", scale: 2, maxEdge: 4096, includeImage: true
})
```

For an 800 by 450 frame, a scale of 2 requests 1600 by 900 pixels. Check `output.result.preview.width` and `height`. Bleed can reduce the scale to fit `maxEdge`. The default export scale is 1. Review the render, then call `tools.bleed.export({planId})`. The saved bytes match the full PNG digest.

`maxEdge` sets an upper limit. Chromium can round a scaled canvas one pixel over that limit. The plugin discards that render and requests a new one with a one-pixel margin. It checks the PNG dimensions against the original limit. This also applies to previews and thumbnails.

The browser renderer uses the editor assets in a private Chromium process. The CPU renderer is useful for geometry, but its font measurements can differ. The plugin labels CPU previews. An explicit browser request fails if it cannot use Chromium.
