import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import JSZip from "jszip";
import { EPub } from "../epub.ts";

it("prints CLI help for --help and -h", () => {
	for (const flag of ["--help", "-h"]) {
		const help = execFileSync(process.execPath, ["--experimental-strip-types", "cli.ts", flag], {
			encoding: "utf8",
		});
		assert.match(help, /^Usage: epub /);
		assert.match(help, /epub example\/alice\.epub/);
		assert.match(help, /epub https:\/\//);
	}
});

describe("EPub", () => {
	it("init", () => {
		const epub = new EPub("./example/alice.epub");
		assert.strictEqual(epub.imageroot, "/images/");
	});

	it("basic parsing", async () => {
		const epub = new EPub("./example/alice.epub");

		await epub.parse();

		assert.ok(epub.metadata.title);
		assert.equal(epub.metadata.title, "Alice's Adventures in Wonderland");

		assert.equal(epub.toc.length, 14);

		assert.ok(epub.toc[3].level);
		assert.ok(epub.toc[3].order);
		assert.ok(epub.toc[3].title);
		assert.ok(epub.toc[3].href);
		assert.ok(epub.toc[3].id);

		assert.strictEqual(epub.imageroot, "/images/");
	});

	it("supports empty chapters", () => {
		const branch = [{ navLabel: { text: "" } }];
		const epub = new EPub("");
		const res = epub.walkNavMap(branch, [], {});
		assert.ok(res);
	});

	it("preserves numeric NCX titles", async () => {
		const zip = new JSZip();
		zip.file("mimetype", "application/epub+zip");
		zip.file(
			"META-INF/container.xml",
			`<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
				<rootfiles>
					<rootfile full-path="book.opf" media-type="application/oebps-package+xml"/>
				</rootfiles>
			</container>`,
		);
		zip.file(
			"book.opf",
			`<package version="2.0" unique-identifier="uid" xmlns="http://www.idpf.org/2007/opf">
				<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
					<dc:title>Example</dc:title>
					<dc:language>en</dc:language>
					<dc:identifier id="uid">example</dc:identifier>
				</metadata>
				<manifest>
					<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
					<item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/>
				</manifest>
				<spine toc="ncx"><itemref idref="chapter"/></spine>
			</package>`,
		);
		zip.file(
			"toc.ncx",
			`<ncx version="2005-1" xmlns="http://www.daisy.org/z3986/2005/ncx/">
				<head>
					<meta name="dtb:uid" content="example"/>
					<meta name="dtb:depth" content="1"/>
					<meta name="dtb:totalPageCount" content="0"/>
					<meta name="dtb:maxPageNumber" content="0"/>
				</head>
				<docTitle><text>Example</text></docTitle>
				<navMap>
					<navPoint id="one" playOrder="1">
						<navLabel><text>0029</text></navLabel>
						<content src="chapter.xhtml"/>
					</navPoint>
				</navMap>
			</ncx>`,
		);
		zip.file(
			"chapter.xhtml",
			`<html xmlns="http://www.w3.org/1999/xhtml">
				<head><title>0029</title></head>
				<body><p>Example</p></body>
			</html>`,
		);

		const epub = new EPub(await zip.generateAsync({ type: "nodebuffer" }));
		await epub.parse();

		assert.equal(epub.toc.length, 1);
		assert.equal(epub.toc[0].title, "0029");
		assert.equal(epub.toc[0].order, 1);
	});

	it("raises descriptive errors", async () => {
		const epub = new EPub("./example/alice_broken.epub");

		try {
			await epub.parse();
		} catch (err) {
			assert.ok((err as Error).message.includes("Parsing container XML failed"));
			return;
		}
		assert.fail("should not get here");
	});
});
