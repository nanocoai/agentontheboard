import Darwin
import Foundation

/// The loopback address the browser comes back to after a sign-in (RFC 8252): http://127.0.0.1:<port>/callback,
/// open for one sign-in only. It answers every request with a small page and keeps waiting for the one that
/// carries this sign-in's state.
public final class Loopback: @unchecked Sendable {
    public static let maxHeadBytes = 16384

    public let port: UInt16
    private var fd: Int32

    public enum Failure: Error { case cannotListen }

    public init() throws {
        let sock = socket(AF_INET, SOCK_STREAM, 0)
        guard sock >= 0 else { throw Failure.cannotListen }
        var addr = sockaddr_in()
        addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        addr.sin_family = sa_family_t(AF_INET)
        addr.sin_port = 0
        addr.sin_addr.s_addr = inet_addr("127.0.0.1")
        let bound = withUnsafePointer(to: &addr) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { bind(sock, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) }
        }
        guard bound == 0, listen(sock, 8) == 0 else {
            Darwin.close(sock)
            throw Failure.cannotListen
        }
        var got = sockaddr_in()
        var len = socklen_t(MemoryLayout<sockaddr_in>.size)
        _ = withUnsafeMutablePointer(to: &got) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { getsockname(sock, $0, &len) }
        }
        fd = sock
        port = UInt16(bigEndian: got.sin_port)
    }

    deinit { close() }

    public var redirect: String { "http://127.0.0.1:\(port)\(OIDC.callbackPath)" }

    public func close() {
        if fd >= 0 {
            Darwin.close(fd)
            fd = -1
        }
    }

    /// Waits for this sign-in to come back from the browser, for up to `timeout` seconds. Blocks: call it off the
    /// main thread. `cancelled` is asked about five times a second.
    public func wait(state: String, issuer: String, timeout: Double = 300,
                     cancelled: () -> Bool = { false }) -> OIDC.Callback {
        let end = Date().addingTimeInterval(timeout)
        while Date() < end {
            if cancelled() { return .failed("Sign-in cancelled.") }
            guard fd >= 0 else { return .failed("Sign-in cancelled.") }
            var p = pollfd(fd: fd, events: Int16(POLLIN), revents: 0)
            if poll(&p, 1, 200) <= 0 { continue }
            let c = accept(fd, nil, nil)
            if c < 0 { continue }
            defer { Darwin.close(c) }
            var one: Int32 = 1
            setsockopt(c, SOL_SOCKET, SO_NOSIGPIPE, &one, socklen_t(MemoryLayout<Int32>.size))
            guard let head = readHead(c) else { continue }
            let line = head.split(separator: "\r\n", maxSplits: 1).first.map(String.init) ?? ""
            let bits = line.split(separator: " ")
            let method = bits.count > 0 ? String(bits[0]) : ""
            let target = bits.count > 1 ? String(bits[1]) : ""
            let j = OIDC.judgeCallback(method: method, target: target, state: state, issuer: issuer)
            answer(c, status: j.status, words: j.words)
            if j.result != .notOurs { return j.result }
        }
        return .failed("The sign-in did not come back from the browser in \(Int(timeout / 60)) minutes.")
    }

    /// The request's head (up to the empty line), or nil: too big, too slow (10 s) or closed.
    private func readHead(_ c: Int32) -> String? {
        var data = Data()
        let end = Date().addingTimeInterval(10)
        var buf = [UInt8](repeating: 0, count: 4096)
        while Date() < end && data.count <= Loopback.maxHeadBytes {
            var p = pollfd(fd: c, events: Int16(POLLIN), revents: 0)
            if poll(&p, 1, 200) <= 0 { continue }
            let n = read(c, &buf, buf.count)
            if n <= 0 { return nil }
            data.append(buf, count: n)
            if let s = String(data: data, encoding: .isoLatin1), s.contains("\r\n\r\n") { return s }
        }
        return nil
    }

    private func answer(_ c: Int32, status: Int, words: String) {
        let body = Data(OIDC.page(words).utf8)
        let reason = [200: "OK", 400: "Bad Request", 404: "Not Found"][status] ?? "OK"
        let head = "HTTP/1.1 \(status) \(reason)\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: \(body.count)\r\n"
            + "Cache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n"
        var out = Data(head.utf8)
        out.append(body)
        out.withUnsafeBytes { raw in
            var sent = 0
            while sent < raw.count {
                let n = write(c, raw.baseAddress!.advanced(by: sent), raw.count - sent)
                if n <= 0 { break }
                sent += n
            }
        }
    }
}
