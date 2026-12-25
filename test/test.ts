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

	it("resolves chapter URLs and keeps metadata as written (#73)", async () => {
		const zip = new JSZip();
		zip.file("mimetype", "application/epub+zip");
		zip.file(
			"META-INF/container.xml",
			`<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
				<rootfiles>
					<rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
				</rootfiles>
			</container>`,
		);
		zip.file(
			"OEBPS/content.opf",
			`<package version="2.0" unique-identifier="uid" xmlns="http://www.idpf.org/2007/opf">
				<metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
					<dc:title>Demo</dc:title>
					<dc:identifier id="uid" opf:scheme="ISBN">0451524934</dc:identifier>
					<dc:description>Tom &#x26; Jerry &#169; 1940</dc:description>
				</metadata>
				<manifest>
					<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
					<item id="c1" href="Text/ch1.xhtml" media-type="application/xhtml+xml"/>
					<item id="c2" href="Text/chapter%202.xhtml" media-type="application/xhtml+xml"/>
					<item id="pic" href="Images/pic.png" media-type="image/png"/>
				</manifest>
				<spine toc="ncx"><itemref idref="c1"/><itemref idref="c2"/></spine>
			</package>`,
		);
		zip.file(
			"OEBPS/toc.ncx",
			`<ncx version="2005-1" xmlns="http://www.daisy.org/z3986/2005/ncx/">
				<head/>
				<docTitle><text>Demo</text></docTitle>
				<navMap>
					<navPoint id="n1" playOrder="1">
						<navLabel><text>Part One</text></navLabel>
						<content src="Text/ch1.xhtml"/>
						<navPoint id="n2" playOrder="2">
							<navLabel><text>Opening</text></navLabel>
							<content src="Text/ch1.xhtml"/>
						</navPoint>
					</navPoint>
					<navPoint id="n3" playOrder="3">
						<navLabel><text>Two</text></navLabel>
						<content src="Text/chapter%202.xhtml"/>
					</navPoint>
				</navMap>
			</ncx>`,
		);
		const page = (body: string) =>
			`<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title></head><body>${body}</body></html>`;
		zip.file(
			"OEBPS/Text/ch1.xhtml",
			page(
				`<p>One</p><img src="../Images/pic.png" alt="pic"/><a href="ch1.xhtml#top">Top</a><a href="chapter%202.xhtml">Next</a>`,
			),
		);
		zip.file("OEBPS/Text/chapter 2.xhtml", page("<p>Two</p>"));
		zip.file("OEBPS/Images/pic.png", "PNG");

		const epub = new EPub(await zip.generateAsync({ type: "nodebuffer" }));
		await epub.parse();

		assert.equal(
			await epub.getChapter("c1"),
			'<p>One</p><img src="/images/pic/OEBPS/Images/pic.png" alt="pic"/>' +
				'<a href="/links/c1/OEBPS/Text/ch1.xhtml#top">Top</a>' +
				'<a href="/links/c2/OEBPS/Text/chapter%202.xhtml">Next</a>',
		);
		assert.equal(await epub.getChapter("c2"), "<p>Two</p>");
		assert.equal((await epub.getImage("pic")).data.toString(), "PNG");

		assert.equal(epub.metadata.ISBN, "0451524934");
		assert.equal(epub.metadata.description, "Tom & Jerry © 1940");

		assert.deepEqual(
			epub.toc.map((t) => [t.level, t.title, t.id]),
			[
				[0, "Part One", "c1"],
				[1, "Opening", "c1"],
				[0, "Two", "c2"],
			],
		);
		assert.notEqual(epub.toc[0], epub.toc[1]);
		assert.equal(epub.manifest.c1.title, undefined);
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
