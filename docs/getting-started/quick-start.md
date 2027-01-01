# Quick start

Ask OpenCode to create an editable cover. This example uses a solid background and a single text layer. The destination folder must already exist.

```js
const plan = await tools.bleed.plan_create({
  title: "Field notes", width: 800, height: 450, background: "#F8F3EB",
  layers: [{ kind: "text", name: "Title", text: "Quiet hours", x: 48, y: 70,
    width: 690, height: 100, fontSize: 68, fontWeight: 700, fill: "#262030" }],
  renderer: "browser", includeImage: true, output: "cover.bleed"
})
return plan
```

Review the thumbnail, frame ID, lint counts and destination. Use the returned `planId` in the same session with `tools.bleed.create({planId})`. The plugin saves the file once. Keep the `frame` and `layerIds` from `output.result` for the [next edit](../guides/editing.md).
