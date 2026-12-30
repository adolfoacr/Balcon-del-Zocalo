// Recorrido dentro de la app de verdad: pantalla web → Capacitor → iPhone → pantalla web.
// La app se prepara en modo demostración (preparar.mjs --demo), así que no toca la base.
import UIKit
import WebKit
import XCTest
import Capacitor

@MainActor
final class RecorridoTests: XCTestCase {
    private var pagina: WKWebView!

    override func setUp() async throws {
        pagina = try await buscarPagina()
    }

    func testElLibroSeLeeYSeGuardaSinCuenta() async throws {
        try await abrir(persona: "visitante", ruta: "#libro")
        // La demostración muestra lo publicado, y esas frases se pueden cambiar u ocultar desde el editor:
        // se comprueba lo que importa, que sin cuenta se puede descargar.
        try await esperar("ofrece descargar el libro sin cuenta", "document.querySelector('[data-download]:not([disabled])')")
        try await foto("1-libro")
        try await tocar("[data-download]")
        let ventana = try await ventanaDeGuardar()
        let archivo = try XCTUnwrap(archivoPorGuardar(), "el libro debe estar listo para guardarse")
        XCTAssertEqual(archivo.lastPathComponent, "Del descarte al descubrimiento.pdf")
        let contenido = try Data(contentsOf: archivo)
        XCTAssertEqual(contenido.prefix(5), Data("%PDF-".utf8))
        XCTAssertGreaterThan(contenido.count, 1_000_000, "el libro llega completo")
        // Quien toca «Guardar» es el sistema, no la app: aquí se avisa lo mismo que avisaría él.
        ventana.delegate?.documentPicker?(ventana, didPickDocumentsAt: [archivo])
        ventana.dismiss(animated: false)
        try await esperar("avisa que quedó guardado", "document.body.innerText.includes('Descarga lista')")
        XCTAssertNil(archivoPorGuardar(), "la copia temporal se borra")

        try await abrir(persona: "visitante", ruta: "#libro/leer")
        try await esperar("el libro se lee dentro de la app", "/Página 1 de \\d+/.test(document.body.innerText)", segundos: 60)
        try await foto("2-lector")
    }

    func testCancelarLaDescargaNoDiceQueSeGuardo() async throws {
        try await abrir(persona: "visitante", ruta: "#libro")
        try await tocar("[data-download]")
        let ventana = try await ventanaDeGuardar()
        ventana.delegate?.documentPickerWasCancelled?(ventana)
        ventana.dismiss(animated: false)
        try await esperar("el botón vuelve a estar listo", "!document.querySelector('[data-download]').disabled")
        let avisos = try await evaluar("document.querySelectorAll('#avisos .aviso-flotante').length") as? Int
        XCTAssertEqual(avisos, 0, "cancelar no es un error ni una descarga")
    }

    func testTodoEstaAbiertoYSoloSeCobraLaTienda() async throws {
        try await abrir(persona: "visitante", ruta: "#recetario")
        for ruta in ["#inicio", "#recetario", "#libro", "#cuenta", "#tienda", "#privacidad"] {
            try await evaluar("location.hash = '\(ruta)'")
            try await esperar("abre \(ruta)", "document.body.dataset.ruta === '\(ruta.dropFirst())' && document.querySelector('#contenido > *')")
            let texto = try await evaluar("document.body.innerText") as? String
            // El aviso de privacidad sí nombra a Stripe: cobra las piezas de la Tienda, lo único que se vende.
            let prohibido = ruta == "#privacidad" ? "suscripci|app store" : "suscripci|stripe|app store"
            XCTAssertNil(texto?.range(of: prohibido, options: [.regularExpression, .caseInsensitive]), "\(ruta) no debe hablar de suscripciones ni de cobros")
        }
        try await foto("3-privacidad")
    }

    // MARK: - Guardar

    private func ventanaDeGuardar() async throws -> UIDocumentPickerViewController {
        for _ in 0..<150 {
            if let ventana = pagina.window?.rootViewController.flatMap({ self.encima(de: $0) }) as? UIDocumentPickerViewController, !ventana.isBeingPresented { return ventana }
            try await Task.sleep(for: .milliseconds(200))
        }
        try? await foto("falla-guardar")
        XCTFail("no se abrió la ventana para guardar el archivo")
        throw CancellationError()
    }
    private func encima(de pantalla: UIViewController) -> UIViewController { pantalla.presentedViewController.map { encima(de: $0) } ?? pantalla }
    private func archivoPorGuardar() -> URL? {
        let temporal = FileManager.default.temporaryDirectory
        let carpetas = (try? FileManager.default.contentsOfDirectory(at: temporal, includingPropertiesForKeys: nil)) ?? []
        return carpetas.lazy.compactMap { try? FileManager.default.contentsOfDirectory(at: $0, includingPropertiesForKeys: nil).first { $0.pathExtension == "pdf" } }.first
    }

    // MARK: - Ayudas

    private func buscarPagina() async throws -> WKWebView {
        for _ in 0..<100 {
            let ventanas = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows)
            if let web = ventanas.lazy.compactMap({ self.web(en: $0) }).first { return web }
            try await Task.sleep(for: .milliseconds(100))
        }
        XCTFail("la app no abrió su página")
        throw CancellationError()
    }
    private func web(en vista: UIView) -> WKWebView? { (vista as? WKWebView) ?? vista.subviews.lazy.compactMap { self.web(en: $0) }.first }

    @discardableResult
    private func evaluar(_ codigo: String, cuerpo: Bool = false) async throws -> Any? {
        try await pagina.callAsyncJavaScript(cuerpo ? codigo : "return (\(codigo));", contentWorld: .page)
    }
    private func esperar(_ que: String, _ condicion: String, segundos: Int = 20, linea: UInt = #line) async throws {
        for _ in 0..<(segundos * 5) {
            if (try? await evaluar("Boolean(\(condicion))")) as? Bool == true { return }
            try await Task.sleep(for: .milliseconds(200))
        }
        let texto = try? await evaluar("location.href + '\\n' + document.body.innerText.slice(0, 1500)")
        try? await foto("falla-\(linea)")
        XCTFail("No pasó: \(que)\n\(texto ?? "")", line: linea)
        throw CancellationError()
    }
    private func abrir(persona: String, ruta: String) async throws {
        // Mientras carga, WebKit muestra una página en blanco que también responde: hay que esperar a la de la app.
        try await esperar("la app arranca", "location.protocol === 'capacitor:' && !document.body.classList.contains('cargando') && document.querySelector('#contenido > *')", segundos: 90)
        let marca = Int.random(in: 1...1_000_000)
        try await evaluar("window.vieja = \(marca); const { service } = await import('/app/store.js'); service.become('\(persona)'); location.hash = '\(ruta)'; setTimeout(() => location.reload(), 50); return true;", cuerpo: true)
        try await esperar("la app vuelve a abrir", "window.vieja !== \(marca) && !document.body.classList.contains('cargando') && document.querySelector('#contenido > *')", segundos: 60)
    }
    private func tocar(_ selector: String) async throws {
        try await esperar("se puede tocar \(selector)", "document.querySelector('\(selector)') && !document.querySelector('\(selector)').disabled")
        try await evaluar("document.querySelector('\(selector)').click()")
    }
    private func foto(_ nombre: String) async throws {
        try await Task.sleep(for: .milliseconds(600))
        let imagen = try await pagina.takeSnapshot(configuration: nil)
        let adjunto = XCTAttachment(image: imagen); adjunto.name = nombre; adjunto.lifetime = .keepAlways; add(adjunto)
        try imagen.pngData()?.write(to: URL(fileURLWithPath: "/tmp/id-balcon-\(nombre).png"))
    }
}
