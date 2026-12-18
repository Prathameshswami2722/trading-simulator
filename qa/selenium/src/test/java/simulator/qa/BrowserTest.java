package simulator.qa;

import com.aventstack.extentreports.ExtentReports;
import com.aventstack.extentreports.ExtentTest;
import com.aventstack.extentreports.reporter.ExtentSparkReporter;
import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.logging.FileHandler;
import java.util.logging.Logger;
import java.util.logging.SimpleFormatter;
import org.openqa.selenium.OutputType;
import org.openqa.selenium.TakesScreenshot;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeDriver;
import org.openqa.selenium.chrome.ChromeOptions;
import org.testng.ITestResult;
import org.testng.annotations.AfterMethod;
import org.testng.annotations.AfterSuite;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.BeforeSuite;

abstract class BrowserTest {
    private final Path results = Path.of(System.getProperty("qa.results")).toAbsolutePath().normalize();
    private final Logger log = Logger.getLogger("simulator.qa");
    private FileHandler fileLog;
    private ExtentReports report;
    private ExtentTest test;
    WebDriver driver;
    final String baseUrl = System.getenv().getOrDefault("QA_BASE_URL", "http://localhost:5173");
    final TradingApi api = new TradingApi(System.getenv().getOrDefault("QA_API_URL", "http://127.0.0.1:5000"));

    @BeforeSuite
    public void startReport() throws Exception {
        Files.createDirectories(results.resolve("screenshots"));
        fileLog = new FileHandler(results.resolve("execution.log").toString(), false);
        fileLog.setFormatter(new SimpleFormatter());
        log.addHandler(fileLog);
        report = new ExtentReports();
        report.attachReporter(new ExtentSparkReporter(results.resolve("index.html").toString()));
        report.setSystemInfo("Application", baseUrl);
        report.setSystemInfo("Browser", "Chrome");
    }

    @BeforeMethod
    public void openBrowser(Method method) {
        test = report.createTest(method.getName());
        step("Start a fresh Chrome session");
        ChromeOptions options = new ChromeOptions();
        options.addArguments("--window-size=1440,1000", "--disable-dev-shm-usage");
        if (!Boolean.parseBoolean(System.getenv("QA_HEADED"))) options.addArguments("--headless=new");
        driver = new ChromeDriver(options);
    }

    void step(String message) {
        log.info(message);
        test.info(message);
    }

    @AfterMethod(alwaysRun = true)
    public void finishCase(ITestResult result) {
        try {
            if (test == null) return;
            if (result.isSuccess()) {
                test.pass("Assertions passed");
            } else if (result.getStatus() == ITestResult.SKIP) {
                test.skip("Test skipped. See TestNG output for the configuration failure.");
            } else {
                if (result.getThrowable() != null) test.fail(result.getThrowable());
                if (driver != null) {
                    String screenshot = "screenshots/" + result.getName() + ".png";
                    try {
                        Files.write(results.resolve(screenshot), ((TakesScreenshot) driver).getScreenshotAs(OutputType.BYTES));
                        test.addScreenCaptureFromPath(screenshot);
                    } catch (Exception error) {
                        log.warning("Screenshot unavailable: " + error.getMessage());
                    }
                }
            }
            log.info(result.getName() + " — " + (result.isSuccess() ? "PASS" :
                    result.getStatus() == ITestResult.SKIP ? "SKIP" : "FAIL"));
        } finally {
            if (driver != null) {
                try {
                    driver.quit();
                } finally {
                    driver = null;
                }
            }
            if (report != null) report.flush();
        }
    }

    @AfterSuite(alwaysRun = true)
    public void finishReport() {
        if (report != null) report.flush();
        if (fileLog != null) {
            log.removeHandler(fileLog);
            fileLog.close();
        }
    }
}
