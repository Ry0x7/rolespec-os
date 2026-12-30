// @vitest-environment node
import { Document, Page, Text, renderToBuffer } from "@react-pdf/renderer"
import { expect, it } from "vitest"
import "../setup"

it("embeds regular, italic and bold Inter in PDF exports", async () => {
  const pdf = await renderToBuffer(
    <Document>
      <Page>
        <Text style={{ fontFamily: "Inter" }}>Regular</Text>
        <Text style={{ fontFamily: "Inter", fontStyle: "italic" }}>Italic</Text>
        <Text style={{ fontFamily: "Inter-Bold" }}>Bold</Text>
      </Page>
    </Document>
  )
  expect(pdf.toString("latin1").match(/\/FontFile2\b/g)).toHaveLength(3)
})
