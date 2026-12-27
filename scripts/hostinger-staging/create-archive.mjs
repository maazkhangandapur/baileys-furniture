import { deflateRawSync } from "node:zlib";
import {
  mkdir,
  readFile,
  readdir,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { stagingDirectory } from "./prepare.mjs";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, "../..");
const artifactsDirectory = path.join(repositoryRoot, "artifacts");

const ZIP_LOCAL_FILE_HEADER = 0x04034b50;
const ZIP_CENTRAL_DIRECTORY_HEADER = 0x02014b50;
const ZIP_END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const ZIP_VERSION_20 = 20;
const ZIP_UNIX_CREATOR_VERSION = (3 << 8) | ZIP_VERSION_20;
const ZIP_UTF8_FLAG = 0x0800;
const ZIP_STORE = 0;
const ZIP_DEFLATE = 8;
const DIRECTORY_MODE = 0o040755;
const FILE_MODE = 0o100644;

const crcTable = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = (value & 1) !== 0 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

function crc32(data) {
  let value = 0xffffffff;
  for (const byte of data) {
    value = crcTable[(value ^ byte) & 0xff] ^ (value >>> 8);
  }
  return (value ^ 0xffffffff) >>> 0;
}

function dosTimestamp(date) {
  const year = Math.min(2107, Math.max(1980, date.getFullYear()));
  const time =
    (date.getHours() << 11) |
    (date.getMinutes() << 5) |
    Math.floor(date.getSeconds() / 2);
  const day =
    ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, day };
}

function localHeader(entry) {
  const header = Buffer.alloc(30);
  header.writeUInt32LE(ZIP_LOCAL_FILE_HEADER, 0);
  header.writeUInt16LE(ZIP_VERSION_20, 4);
  header.writeUInt16LE(ZIP_UTF8_FLAG, 6);
  header.writeUInt16LE(entry.compressionMethod, 8);
  header.writeUInt16LE(entry.dosTime, 10);
  header.writeUInt16LE(entry.dosDate, 12);
  header.writeUInt32LE(entry.crc, 14);
  header.writeUInt32LE(entry.compressed.length, 18);
  header.writeUInt32LE(entry.uncompressedSize, 22);
  header.writeUInt16LE(entry.name.length, 26);
  header.writeUInt16LE(0, 28);
  return header;
}

function centralDirectoryHeader(entry) {
  const header = Buffer.alloc(46);
  header.writeUInt32LE(ZIP_CENTRAL_DIRECTORY_HEADER, 0);
  header.writeUInt16LE(ZIP_UNIX_CREATOR_VERSION, 4);
  header.writeUInt16LE(ZIP_VERSION_20, 6);
  header.writeUInt16LE(ZIP_UTF8_FLAG, 8);
  header.writeUInt16LE(entry.compressionMethod, 10);
  header.writeUInt16LE(entry.dosTime, 12);
  header.writeUInt16LE(entry.dosDate, 14);
  header.writeUInt32LE(entry.crc, 16);
  header.writeUInt32LE(entry.compressed.length, 20);
  header.writeUInt32LE(entry.uncompressedSize, 24);
  header.writeUInt16LE(entry.name.length, 28);
  header.writeUInt16LE(0, 30);
  header.writeUInt16LE(0, 32);
  header.writeUInt16LE(0, 34);
  header.writeUInt16LE(0, 36);
  header.writeUInt32LE(entry.externalAttributes, 38);
  header.writeUInt32LE(entry.localOffset, 42);
  return header;
}

function endOfCentralDirectory(entryCount, centralSize, centralOffset) {
  const record = Buffer.alloc(22);
  record.writeUInt32LE(ZIP_END_OF_CENTRAL_DIRECTORY, 0);
  record.writeUInt16LE(0, 4);
  record.writeUInt16LE(0, 6);
  record.writeUInt16LE(entryCount, 8);
  record.writeUInt16LE(entryCount, 10);
  record.writeUInt32LE(centralSize, 12);
  record.writeUInt32LE(centralOffset, 16);
  record.writeUInt16LE(0, 20);
  return record;
}

async function collectEntries(sourceDirectory) {
  const collected = [];

  async function visit(directory, relativeDirectory = "") {
    const children = await readdir(directory, { withFileTypes: true });
    children.sort((left, right) => left.name.localeCompare(right.name, "en"));

    for (const child of children) {
      const absolutePath = path.join(directory, child.name);
      const relativePath = relativeDirectory
        ? `${relativeDirectory}/${child.name}`
        : child.name;

      if (child.isSymbolicLink()) {
        throw new Error(`Refusing to archive symbolic link: ${relativePath}`);
      }
      if (child.isDirectory()) {
        const metadata = await stat(absolutePath);
        collected.push({
          archivePath: `${relativePath}/`,
          data: Buffer.alloc(0),
          isDirectory: true,
          modifiedAt: metadata.mtime,
        });
        await visit(absolutePath, relativePath);
        continue;
      }
      if (!child.isFile()) {
        throw new Error(`Unsupported archive entry type: ${relativePath}`);
      }

      const [data, metadata] = await Promise.all([
        readFile(absolutePath),
        stat(absolutePath),
      ]);
      collected.push({
        archivePath: relativePath,
        data,
        isDirectory: false,
        modifiedAt: metadata.mtime,
      });
    }
  }

  await visit(sourceDirectory);
  return collected;
}

export async function createPosixZip(sourceDirectory, outputPath) {
  const rawEntries = await collectEntries(sourceDirectory);
  if (rawEntries.length > 0xffff) {
    throw new Error("ZIP64 is not supported by the staging archive writer.");
  }

  const localParts = [];
  const entries = [];
  let localOffset = 0;
  for (const raw of rawEntries) {
    const name = Buffer.from(raw.archivePath, "utf8");
    const compressionMethod = raw.isDirectory ? ZIP_STORE : ZIP_DEFLATE;
    const compressed = raw.isDirectory
      ? Buffer.alloc(0)
      : deflateRawSync(raw.data, { level: 9 });
    const { time, day } = dosTimestamp(raw.modifiedAt);
    const mode = raw.isDirectory ? DIRECTORY_MODE : FILE_MODE;
    const entry = {
      ...raw,
      name,
      compressionMethod,
      compressed,
      uncompressedSize: raw.data.length,
      crc: crc32(raw.data),
      dosTime: time,
      dosDate: day,
      localOffset,
      externalAttributes:
        (((mode << 16) >>> 0) | (raw.isDirectory ? 0x10 : 0)) >>> 0,
    };
    const header = localHeader(entry);
    localParts.push(header, name, compressed);
    localOffset += header.length + name.length + compressed.length;
    if (localOffset > 0xffffffff) {
      throw new Error("ZIP64 is not supported by the staging archive writer.");
    }
    entries.push(entry);
  }

  const centralParts = [];
  let centralSize = 0;
  for (const entry of entries) {
    const header = centralDirectoryHeader(entry);
    centralParts.push(header, entry.name);
    centralSize += header.length + entry.name.length;
  }

  const archive = Buffer.concat([
    ...localParts,
    ...centralParts,
    endOfCentralDirectory(entries.length, centralSize, localOffset),
  ]);
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, archive, { flag: "wx" });
  return entries.length;
}

function findEndOfCentralDirectory(archive) {
  const minimumOffset = Math.max(0, archive.length - 65_557);
  for (let offset = archive.length - 22; offset >= minimumOffset; offset -= 1) {
    if (archive.readUInt32LE(offset) === ZIP_END_OF_CENTRAL_DIRECTORY) {
      return offset;
    }
  }
  throw new Error("ZIP end-of-central-directory record was not found.");
}

export async function inspectZipMetadata(archivePath) {
  const archive = await readFile(archivePath);
  const endOffset = findEndOfCentralDirectory(archive);
  const entryCount = archive.readUInt16LE(endOffset + 10);
  const centralSize = archive.readUInt32LE(endOffset + 12);
  const centralOffset = archive.readUInt32LE(endOffset + 16);
  if (centralOffset + centralSize > endOffset) {
    throw new Error("ZIP central directory is outside the archive bounds.");
  }

  const entries = [];
  let offset = centralOffset;
  for (let index = 0; index < entryCount; index += 1) {
    if (archive.readUInt32LE(offset) !== ZIP_CENTRAL_DIRECTORY_HEADER) {
      throw new Error(`Invalid ZIP central entry at index ${index}.`);
    }
    const madeBy = archive.readUInt16LE(offset + 4);
    const nameLength = archive.readUInt16LE(offset + 28);
    const extraLength = archive.readUInt16LE(offset + 30);
    const commentLength = archive.readUInt16LE(offset + 32);
    const externalAttributes = archive.readUInt32LE(offset + 38);
    const name = archive
      .subarray(offset + 46, offset + 46 + nameLength)
      .toString("utf8");
    const mode = externalAttributes >>> 16;
    entries.push({
      name,
      createSystem: madeBy >>> 8,
      externalAttributes,
      mode,
      permissions: mode & 0o7777,
      type: mode & 0o170000,
      isDirectory: name.endsWith("/") || name.endsWith("\\"),
    });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  if (offset !== centralOffset + centralSize) {
    throw new Error("ZIP central-directory length does not match its entries.");
  }
  return entries;
}

export function validatePosixZipEntries(entries) {
  const names = new Set();
  for (const entry of entries) {
    if (names.has(entry.name)) throw new Error(`Duplicate ZIP entry: ${entry.name}`);
    names.add(entry.name);
    if (entry.name.includes("\\")) {
      throw new Error(`ZIP entry uses a backslash: ${entry.name}`);
    }
    if (entry.createSystem !== 3) {
      throw new Error(`ZIP entry is not marked as Unix: ${entry.name}`);
    }
    const expectedMode = entry.isDirectory ? DIRECTORY_MODE : FILE_MODE;
    if (entry.mode !== expectedMode) {
      throw new Error(
        `ZIP mode mismatch for ${entry.name}: 0${entry.mode.toString(8)}`,
      );
    }
  }

  for (const entry of entries) {
    const parts = entry.name.replace(/\/$/, "").split("/");
    parts.pop();
    let parent = "";
    for (const part of parts) {
      parent += `${part}/`;
      if (!names.has(parent)) {
        throw new Error(`ZIP is missing explicit parent directory: ${parent}`);
      }
    }
  }
}

async function main() {
  const [commandOrSource, outputArgument] = process.argv.slice(2);
  if (commandOrSource === "--inspect") {
    if (!outputArgument) throw new Error("An archive path is required.");
    const entries = await inspectZipMetadata(path.resolve(outputArgument));
    const summary = entries.reduce(
      (current, entry) => {
        current.createSystems.add(entry.createSystem);
        if (entry.isDirectory) current.directoryModes.add(entry.mode);
        else current.fileModes.add(entry.mode);
        if (entry.name.includes("\\")) current.backslashEntries += 1;
        return current;
      },
      {
        createSystems: new Set(),
        directoryModes: new Set(),
        fileModes: new Set(),
        backslashEntries: 0,
      },
    );
    console.log(
      JSON.stringify(
        {
          entries: entries.length,
          directories: entries.filter((entry) => entry.isDirectory).length,
          files: entries.filter((entry) => !entry.isDirectory).length,
          symlinks: entries.filter((entry) => entry.type === 0o120000).length,
          otherTypes: entries.filter(
            (entry) => ![0o040000, 0o100000].includes(entry.type),
          ).length,
          createSystems: [...summary.createSystems],
          directoryModes: [...summary.directoryModes].map(
            (mode) => `0${mode.toString(8)}`,
          ),
          fileModes: [...summary.fileModes].map(
            (mode) => `0${mode.toString(8)}`,
          ),
          backslashEntries: summary.backslashEntries,
          missingExplicitParents: entries.filter((entry) => {
            const names = new Set(
              entries.map((candidate) => candidate.name.replaceAll("\\", "/")),
            );
            const normalizedName = entry.name.replaceAll("\\", "/");
            const parts = normalizedName.replace(/\/$/, "").split("/");
            parts.pop();
            let parent = "";
            for (const part of parts) {
              parent += `${part}/`;
              if (!names.has(parent)) return true;
            }
            return false;
          }).length,
        },
        null,
        2,
      ),
    );
    return;
  }

  if (!commandOrSource || !outputArgument) {
    throw new Error("Usage: node create-archive.mjs <source-directory> <zip-path>");
  }
  const sourceDirectory = path.resolve(commandOrSource);
  const outputPath = path.resolve(outputArgument);
  if (sourceDirectory !== path.resolve(stagingDirectory)) {
    throw new Error("The source must be the prepared Hostinger staging directory.");
  }
  const expectedOutputPrefix = path.resolve(artifactsDirectory) + path.sep;
  if (!outputPath.startsWith(expectedOutputPrefix)) {
    throw new Error("The staging ZIP must be written under artifacts.");
  }

  const createdCount = await createPosixZip(sourceDirectory, outputPath);
  const entries = await inspectZipMetadata(outputPath);
  validatePosixZipEntries(entries);
  if (createdCount !== entries.length) {
    throw new Error("ZIP entry count changed after creation.");
  }
  console.log(`Created ${outputPath}`);
  console.log(`Verified ${entries.length} entries with directories 0755 and files 0644.`);
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await main();
}
