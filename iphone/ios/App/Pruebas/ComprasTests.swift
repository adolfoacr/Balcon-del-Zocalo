// Compra de verdad dentro de la app, con la tienda simulada de Xcode: pantalla web → Capacitor → StoreKit → pantalla web.
// La app se prepara en modo demostración (preparar-app.mjs --demo), así que no toca la base ni cobra. Los precios son inventados.
import StoreKit
import StoreKitTest
import WebKit
import XCTest
import Capacitor

/// En iOS 27 la app se conecta a la tienda real de pruebas de Apple si pregunta antes de que exista la simulada.
/// Por eso esto corre antes, en otro proceso, y deja la simulada lista en el teléfono. Los resultados se ven en ComprasTests.
@MainActor
final class PrepararTienda: XCTestCase {
    func testDejarListaLaTiendaSimulada() async throws {
        let tienda = try SKTestSession(configurationFileNamed: "Tienda")
        tienda.clearTransactions()
        let productos = try await productosDePrueba()
        print("Tienda simulada: \(productos.map(\.id))")
    }
}

private let anual = "com.balcondelzocalo.idbalcon.anual"
@MainActor
private func productosDePrueba() async throws -> [Product] {
    for _ in 0..<30 {
        let productos = try await Product.products(for: [anual])
        if !productos.isEmpty { return productos }
        try await Task.sleep(for: .seconds(1))
    }
    return []
}

@MainActor
final class ComprasTests: XCTestCase {
    private var tienda: SKTestSession!
    private var pagina: WKWebView!

    override func setUp() async throws {
        tienda = try SKTestSession(configurationFileNamed: "Tienda")
        tienda.resetToDefaultState()
        tienda.disableDialogs = true
        tienda.clearTransactions()
        let productos = try await productosDePrueba()
        if productos.isEmpty { XCTFail("la tienda simulada no entrega productos"); throw CancellationError() }
        pagina = try await buscarPagina()
        try await abrir(persona: "cuenta", ruta: "#planes", sinCompras: true)
    }

    func testCompraRenuevaYNoSePagaDosVeces() async throws {
        try await esperar("la pantalla muestra los precios de la App Store", "document.body.innerText.includes('777') && document.body.innerText.includes('199')")
        try await foto("1-planes")
        try await tocar("[data-buy=suscripcion-anual]")
        try await esperar("la suscripción queda activa", "document.body.innerText.includes('Tu suscripción está activa')")
        try await esperar("el botón ya no permite pagar otra vez", "document.querySelector('[data-buy=suscripcion-anual]').disabled")
        try await foto("2-comprada")
        try await comprobarTerminadas()
        let antes = try await vencimiento()
        try tienda.forceRenewalOfSubscription(productIdentifier: anual)
        try await esperar("la renovación alarga el acceso sin tocar nada", "(await (await import('/app/store.js')).service.rpc('my_account')).access.some((item) => Date.parse(item.expires_at) > \(antes))")
        try await abrir(persona: "cuenta", ruta: "#cuenta")
        try await esperar("Mi cuenta muestra App Store", "document.body.innerText.includes('App Store · Se renueva') && !!document.querySelector('[data-apple-manage]')")
        try await foto("3-cuenta")
        try await abrir(persona: "otra", ruta: "#cuenta")
        try await tocar("[data-restore]")
        try await esperar("otra cuenta no se queda con la compra", "document.body.innerText.includes('ligada a otra cuenta')")
    }

    func testCancelarNoDaAccesoNiMuestraError() async throws {
        try await esperar("hay precio", "document.body.innerText.includes('777')")
        if #available(iOS 17.0, *) { try await tienda.setSimulatedError(.generic(.userCancelled), forAPI: .purchase) }
        try await tocar("[data-buy=suscripcion-anual]")
        try await esperar("el botón vuelve a estar listo", "!document.querySelector('[data-buy=suscripcion-anual]').disabled")
        let avisos = try await evaluar("document.querySelectorAll('#avisos .aviso-flotante').length") as? Int
        XCTAssertEqual(avisos, 0, "cancelar no es un error")
        try await comprobarSinAcceso()
    }

    func testCompraConPermisoDeUnFamiliar() async throws {
        try await esperar("hay precio", "document.body.innerText.includes('777')")
        tienda.askToBuyEnabled = true
        try await tocar("[data-buy=suscripcion-anual]")
        try await esperar("avisa que falta la aprobación", "document.body.innerText.includes('espera aprobación')")
        try await comprobarSinAcceso()
        let pendiente = try XCTUnwrap(tienda.allTransactions().first { $0.pendingAskToBuyConfirmation })
        try tienda.approveAskToBuyTransaction(identifier: pendiente.identifier)
        try await esperar("al aprobarse se activa sola", "document.body.innerText.includes('Tu suscripción está activa')")
    }

    func testSiElServidorFallaLaCompraSeEntregaDespues() async throws {
        try await esperar("hay precio", "document.body.innerText.includes('777')")
        let cuenta = UUID() // en la app real la cuenta es un UUID; la de la demostración no
        try await evaluar("const { service } = await import('/app/store.js'); const { PEOPLE } = await import('/app/services/demo.js'); PEOPLE.cuenta.id = '\(cuenta.uuidString.lowercased())'; service.confirmApple = async () => { throw new Error('sin internet'); }; return true;", cuerpo: true)
        try await tocar("[data-buy=suscripcion-anual]")
        try await esperar("pide no pagar otra vez", "document.body.innerText.includes('No vuelvas a pagar')")
        try await comprobarSinAcceso()
        var ligadas: [UUID?] = []
        for await resultado in Transaction.unfinished { ligadas.append(resultado.unsafePayloadValue.appAccountToken) }
        XCTAssertEqual(ligadas, [cuenta], "la compra queda sin terminar y ligada a la cuenta que pagó")
        try await abrir(persona: "cuenta", ruta: "#planes") // como volver a abrir la app
        try await esperar("la compra llega sola", "document.body.innerText.includes('Tu suscripción está activa')")
        try await comprobarTerminadas()
    }

    // El servidor lee estos campos del recibo firmado: aquí se confirma que StoreKit los manda así.
    func testElReciboLlevaLoQueLeeElServidor() async throws {
        let cuenta = UUID()
        let productos = try await Product.products(for: [anual])
        let producto = try XCTUnwrap(productos.first)
        guard case .success(let resultado) = try await producto.purchase(options: [.appAccountToken(cuenta)]) else { return XCTFail("no se compró") }
        var parte = resultado.jwsRepresentation.split(separator: ".")[1].replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        parte += String(repeating: "=", count: (4 - parte.count % 4) % 4)
        let recibo = try XCTUnwrap(try JSONSerialization.jsonObject(with: XCTUnwrap(Data(base64Encoded: parte))) as? [String: Any])
        XCTAssertEqual(recibo["bundleId"] as? String, "com.balcondelzocalo.idbalcon")
        XCTAssertEqual(recibo["productId"] as? String, anual)
        XCTAssertEqual((recibo["appAccountToken"] as? String)?.lowercased(), cuenta.uuidString.lowercased())
        XCTAssertNotNil(recibo["originalTransactionId"])
        XCTAssertNotNil(recibo["environment"])
        for fecha in ["purchaseDate", "expiresDate", "signedDate"] { XCTAssertGreaterThan(recibo[fecha] as? Double ?? 0, 1_700_000_000_000, "\(fecha) va en milisegundos") }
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
    private func abrir(persona: String, ruta: String, sinCompras: Bool = false) async throws {
        // Mientras carga, WebKit muestra una página en blanco que también responde: hay que esperar a la de la app.
        try await esperar("la app arranca", "location.protocol === 'capacitor:' && !document.body.classList.contains('cargando') && document.querySelector('#contenido > *')", segundos: 90)
        let marca = Int.random(in: 1...1_000_000)
        try await evaluar("window.vieja = \(marca); const { service } = await import('/app/store.js'); \(sinCompras ? "service.data.entitlements = [];" : "") service.become('\(persona)'); location.hash = '\(ruta)'; setTimeout(() => location.reload(), 50); return true;", cuerpo: true)
        try await esperar("la app vuelve a abrir", "window.vieja !== \(marca) && !document.body.classList.contains('cargando') && document.querySelector('#contenido > *')", segundos: 60)
    }
    private func tocar(_ selector: String) async throws {
        try await esperar("se puede tocar \(selector)", "document.querySelector('\(selector)') && !document.querySelector('\(selector)').disabled")
        try await evaluar("document.querySelector('\(selector)').click()")
    }
    private func vencimiento() async throws -> Double {
        let fecha = try await evaluar("Date.parse((await (await import('/app/store.js')).service.rpc('my_account')).access[0].expires_at)")
        return try XCTUnwrap(fecha as? Double)
    }
    private func comprobarSinAcceso() async throws {
        let accesos = try await evaluar("(await (await import('/app/store.js')).service.rpc('my_account')).access.length") as? Int
        XCTAssertEqual(accesos, 0, "no debe haber acceso todavía")
    }
    private func comprobarTerminadas() async throws {
        for _ in 0..<25 {
            var quedan = 0
            for await _ in Transaction.unfinished { quedan += 1 }
            if quedan == 0 { return }
            try await Task.sleep(for: .milliseconds(200))
        }
        XCTFail("La compra entregada debe darse por terminada ante Apple")
    }
    private func foto(_ nombre: String) async throws {
        try await Task.sleep(for: .milliseconds(600))
        let imagen = try await pagina.takeSnapshot(configuration: nil)
        let adjunto = XCTAttachment(image: imagen); adjunto.name = nombre; adjunto.lifetime = .keepAlways; add(adjunto)
        try imagen.pngData()?.write(to: URL(fileURLWithPath: "/tmp/id-balcon-\(nombre).png"))
    }
}
