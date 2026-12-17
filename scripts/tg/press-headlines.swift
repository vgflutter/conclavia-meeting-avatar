import Foundation
import ImageIO
import Vision

// Front-page text is a ranking hint only. Keep the original page order even
// when Vision cannot read a scan, and release each image before the next one.
func headlines(_ base64: String) -> String {
    guard let data = Data(base64Encoded: base64),
          let source = CGImageSourceCreateWithData(data as CFData, nil),
          CGImageSourceGetType(source) as String? == "public.jpeg",
          let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [
              kCGImageSourceCreateThumbnailFromImageAlways: true,
              kCGImageSourceThumbnailMaxPixelSize: 2000
          ] as CFDictionary) else { return "" }
    let scan = VNRecognizeTextRequest()
    scan.recognitionLevel = .accurate
    scan.recognitionLanguages = ["it-IT"]
    scan.usesLanguageCorrection = false
    scan.minimumTextHeight = 0.01
    do { try VNImageRequestHandler(cgImage: image).perform([scan]) }
    catch { return "" }

    // Skip the masthead, narrow columns and the usual advertising strip.
    let lines = (scan.results ?? []).compactMap { line -> (box: CGRect, text: String)? in
        let box = line.boundingBox
        guard (0.30...0.85).contains(box.midY), box.width >= 0.32,
              let hit = line.topCandidates(1).first, hit.confidence >= 0.65,
              hit.string.count >= 8 else { return nil }
        return (box, hit.string)
    }.sorted {
        // Give less weight to type below the fold.
        $0.box.height * min($0.box.midY, 0.52) > $1.box.height * min($1.box.midY, 0.52)
    }
    guard let main = lines.first, main.box.height >= 0.02 else { return "" }
    // Keep the context of a short lead as well as other prominent titles.
    let remaining = lines.dropFirst().sorted { abs($0.box.midY - main.box.minY) < abs($1.box.midY - main.box.minY) }
    let nearby = remaining.filter {
        abs($0.box.midY - main.box.midY) < 0.065 && $0.box.width > main.box.width * 0.75
    }
    let prominent = remaining.filter { $0.box.height >= main.box.height * 0.6 }
    var titles = [String]()
    for text in [main.text] + prominent.map(\.text) + nearby.map(\.text) {
        if !titles.contains(text), (titles + [text]).joined(separator: " | ").count <= 200 { titles.append(text) }
        if titles.count == 3 { break }
    }
    return titles.joined(separator: " | ")
}

let pages = (try? JSONDecoder().decode([String].self, from: FileHandle.standardInput.readDataToEndOfFile())) ?? []
let result = pages.prefix(10).map { page in autoreleasepool { headlines(page) } }
FileHandle.standardOutput.write(try JSONEncoder().encode(result))
