import sys, json
sys.path.insert(0, 'desktop')
from PySide6.QtCore import QFile, QIODevice, QTimer, QUrl
from PySide6.QtWebChannel import QWebChannel
from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile, QWebEngineScript
from PySide6.QtWidgets import QApplication
from PySide6.QtCore import QObject, Slot

app = QApplication([])
prof = QWebEngineProfile("probe")
page = QWebEnginePage(prof)

class B(QObject):
    @Slot(result=str)
    def hi(self): return "hello"
ch = QWebChannel(page); ch.registerObject("native", B())
page.setWebChannel(ch, QWebEngineScript.ScriptWorldId.MainWorld)
f = QFile(":/qtwebchannel/qwebchannel.js"); f.open(QIODevice.OpenModeFlag.ReadOnly)
js = bytes(f.readAll()).decode("utf8")
print("qwebchannel.js length", len(js))
js += "\nwindow.__probe = 1;\n"
sc = QWebEngineScript(); sc.setName("x"); sc.setSourceCode(js)
sc.setInjectionPoint(QWebEngineScript.InjectionPoint.DocumentCreation)
sc.setWorldId(QWebEngineScript.ScriptWorldId.MainWorld)
page.scripts().insert(sc)
page.setHtml("<html><body>x</body></html>", QUrl("http://127.0.0.1:4999/"))
def check():
    page.runJavaScript("JSON.stringify({probe:window.__probe, qwc:typeof window.QWebChannel, qt:typeof window.qt})", lambda r: (print("RESULT", r), app.quit()))
page.loadFinished.connect(lambda ok: QTimer.singleShot(300, check))
QTimer.singleShot(8000, app.quit)
app.exec()
