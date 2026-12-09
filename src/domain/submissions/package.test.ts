import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import {
  communityCrowAnswers,
  payload,
} from "../../../tests/fixtures/submissions/answers";
import {
  createSubmissionPackage,
  PackageError,
  readSubmissionPackage,
  sha256Hex,
} from "./package";
import type { SubmissionPayload } from "./schema";

async function packageWith(bytes: Uint8Array) {
  const answers = communityCrowAnswers();
  answers.photos!.lateral = {
    ...answers.photos!.lateral!,
    file: "photos/lateral.png",
    bytes: bytes.length,
    sha256: await sha256Hex(bytes),
  };
  return payload(answers);
}

const photoBytes = strToU8(
  "not really a PNG, but the package does not decode photos",
);

describe("submission packages", () => {
  it("round-trips a payload and its photos byte for byte", async () => {
    const submission = await packageWith(photoBytes);
    const archive = createSubmissionPackage(
      submission,
      new Map([["photos/lateral.png", photoBytes]]),
    );
    const read = await readSubmissionPackage(archive);
    expect(read.payload).toEqual(submission);
    // Compare contents: typed arrays from different buffers or realms are
    // not deeply equal to each other in jsdom.
    expect(Array.from(read.photos.get("photos/lateral.png")!)).toEqual(
      Array.from(photoBytes),
    );
    expect(
      Array.from(
        createSubmissionPackage(
          submission,
          new Map([["photos/lateral.png", photoBytes]]),
        ),
      ),
    ).toEqual(Array.from(archive));
  });

  const refuses = async (archive: Uint8Array, message: RegExp) => {
    await expect(readSubmissionPackage(archive)).rejects.toThrow(PackageError);
    await expect(readSubmissionPackage(archive)).rejects.toThrow(message);
  };

  const zip = (
    submission: SubmissionPayload | string,
    files: Record<string, Uint8Array>,
  ) =>
    zipSync({
      "submission.json": strToU8(
        typeof submission === "string"
          ? submission
          : JSON.stringify(submission),
      ),
      ...files,
    });

  it("refuses unexpected files, missing photos and checksum mismatches", async () => {
    const submission = await packageWith(photoBytes);
    await refuses(
      zip(submission, {
        "photos/lateral.png": photoBytes,
        "../evil.sh": strToU8("x"),
      }),
      /Unexpected file/,
    );
    await refuses(zip(submission, {}), /missing photos\/lateral\.png/);
    await refuses(
      zip(submission, {
        "photos/lateral.png": strToU8("different bytes, same name.........."),
      }),
      /bytes, not|SHA-256/,
    );
    await refuses(
      zip(submission, {
        "photos/lateral.png": photoBytes,
        "photos/extra.png": photoBytes,
      }),
      /not described/,
    );
  });

  it("refuses broken archives and invalid submission files", async () => {
    await refuses(strToU8("plain text"), /not a readable ZIP/);
    await refuses(zip("{ not json", {}), /not valid UTF-8 JSON/);
    await refuses(
      zip(JSON.stringify({ schema_version: 99 }) as never, {}),
      /does not match the submission schema/,
    );
    await refuses(
      zipSync({ "photos/lateral.png": photoBytes }),
      /no submission\.json/,
    );
  });
});
