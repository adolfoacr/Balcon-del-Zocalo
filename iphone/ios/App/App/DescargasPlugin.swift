import Capacitor
import UIKit

/// Guarda un archivo donde la persona elija, con la ventana «Guardar» de Archivos.
/// Dentro de una app, el iPhone no descarga los archivos que arma la página: sin esto, «Descargar PDF» no hace nada.
@objc(DescargasPlugin)
final class DescargasPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "DescargasPlugin"
    let jsName = "Descargas"
    let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise)]

    private var pending: (call: CAPPluginCall, folder: URL)?

    @objc func save(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), let data = call.getString("data").flatMap({ Data(base64Encoded: $0) }) else {
            call.reject("name and data are required")
            return
        }
        // Una carpeta por archivo: así conserva su nombre aunque se guarde dos veces.
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let file = folder.appendingPathComponent((name as NSString).lastPathComponent)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try data.write(to: file)
        } catch {
            call.reject("The file could not be saved", nil, error)
            return
        }
        DispatchQueue.main.async { self.askWhere(call, file: file, folder: folder) }
    }

    private func askWhere(_ call: CAPPluginCall, file: URL, folder: URL) {
        guard pending == nil, let screen = bridge?.viewController else {
            try? FileManager.default.removeItem(at: folder)
            call.reject("The file could not be saved")
            return
        }
        pending = (call, folder)
        let picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
        picker.delegate = self
        screen.present(picker, animated: true)
    }

    private func finish(saved: Bool) {
        guard let (call, folder) = pending else { return }
        pending = nil
        try? FileManager.default.removeItem(at: folder)
        call.resolve(["saved": saved])
    }
}

extension DescargasPlugin: UIDocumentPickerDelegate {
    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { finish(saved: true) }
    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { finish(saved: false) }
}
