# Edit a design

Use `inspect` for the document fingerprint and page IDs. `layers` shows the tree with a depth from 1 to 8. `find` searches a page by name, kind, text, fill colour or visibility. Narrow the search with `within` or `pageId`. Use `next_cursor` as the next `offset` if results are truncated. Read `node` to check the selected ID, position, lock state and style.

Here `frame` and `titleId` stand for the IDs you just checked:

```js
return await tools.bleed.plan_edit({
  file: "cover.bleed", nodeId: frame, output: "revision.bleed",
  changes: [{ id: titleId, text: "Night shift", fill: "#15325B" }],
  additions: [{ parent: frame, kind: "rect", x: 48, y: 180, width: 150, height: 8,
    radius: 4, fill: "#D7513D" }],
  includeImage: true, renderer: "browser"
})
```

`nodeId` selects the review area. `parent` places an addition inside a frame. Without a parent, the addition goes on the selected or active page. Check all affected areas. A title outside the selected area can change while the thumbnails stay identical. Give one change per ID. The plugin supports plain text. Preserve a mixed-style title in the editor.

To insert a picture, add `{kind:"image",file:"photo.png",altText:"A blue radio on a desk.",parent:frame,x:400,y:50,width:300,height:300,fade:"right"}`. A fade rasterises the placed image and adds a linear alpha mask. Omit it to keep an image fill. All coordinates are relative to the parent. Layer order runs from back to front.

If lint reports `image-alt`, use a change such as `{id:imageId,altText:"A blue radio on a desk."}`. Check `node.alt_text` on the reopened copy. A description can change without altering the pixels. The description stays in the design. Supply it separately when publishing the PNG.

Review the before and after thumbnails and lint counts. Call `tools.bleed.edit({planId})` with the returned ID. Open the copy with `inspect` and [check the export](quality.md).
