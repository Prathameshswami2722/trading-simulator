package simulator.qa;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;

abstract class Page {
    final WebDriver driver;
    final WebDriverWait wait;

    Page(WebDriver driver) {
        this.driver = driver;
        wait = new WebDriverWait(driver, Duration.ofSeconds(10));
    }

    WebElement visible(By locator) {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(locator));
    }

    void click(By locator) {
        wait.until(ExpectedConditions.elementToBeClickable(locator)).click();
    }

    static By button(String text) {
        return By.xpath("//button[normalize-space(.)='" + text + "']");
    }

    void navigate(String label) {
        click(By.cssSelector("nav[aria-label='Workspace'] a[aria-label='" + label + "']"));
    }
}

final class LoginPage extends Page {
    LoginPage(WebDriver driver) {
        super(driver);
    }

    void submit(String baseUrl, String email, String password) {
        driver.get(baseUrl + "/login");
        visible(By.id("email")).sendKeys(email);
        visible(By.id("password")).sendKeys(password);
        click(button("Sign In"));
    }

    String error() {
        return visible(By.cssSelector("form [role='alert']")).getText();
    }
}

final class OverviewPage extends Page {
    OverviewPage(WebDriver driver) {
        super(driver);
    }

    void awaitSignedIn() {
        wait.until(ExpectedConditions.urlMatches(".*/dashboard/?$"));
        visible(button("Sign out"));
    }

    String accountEmail() {
        return visible(By.cssSelector(".account-email")).getDomAttribute("title");
    }

    void awaitBalance(String label, BigDecimal expected) {
        By balance = By.xpath("//span[normalize-space(.)='" + label + "']/following-sibling::strong");
        wait.withMessage("Expected " + label + " to display " + expected).until(browser -> {
            String value = browser.findElement(balance).getText().replace(",", "");
            return !value.equals("—") && new BigDecimal(value).compareTo(expected) == 0;
        });
    }
}

final class TerminalPage extends Page {
    TerminalPage(WebDriver driver) {
        super(driver);
    }

    void order(String side, String quantity) {
        click(By.xpath("//section[contains(@class,'ticket')]//button[normalize-space(.)='" + side + "']"));
        WebElement input = visible(By.id("quantity"));
        input.clear();
        input.sendKeys(quantity);
        click(button(side.equals("BUY") ? "Buy BTC" : "Sell BTC"));
    }

    void awaitFill(String side, String quantity) {
        wait.until(ExpectedConditions.textToBePresentInElementLocated(
                By.cssSelector(".notice[role='status']"), "Paper fill · " + side + " " + quantity + " BTC/USDT"));
    }

    String rejection() {
        return visible(By.cssSelector(".notice[role='alert']")).getText().replaceFirst("\\s*×$", "");
    }
}

final class HistoryPage extends Page {
    record Execution(String pair, String side, String quantity, String price, String record) {}

    private static final By ROWS = By.cssSelector("main table tbody tr");

    HistoryPage(WebDriver driver) {
        super(driver);
    }

    List<Execution> awaitExecutions(int count) {
        return wait.withMessage("Expected " + count + " completed executions").until(browser -> {
            List<List<WebElement>> rows = browser.findElements(ROWS).stream()
                    .map(row -> row.findElements(By.tagName("td"))).toList();
            if (rows.size() != count || rows.stream().anyMatch(cells -> cells.size() != 6)) return null;
            return rows.stream().map(cells -> new Execution(
                    cells.get(0).getText(), cells.get(1).getText(), cells.get(2).getText(),
                    cells.get(3).getText(), cells.get(5).getText())).toList();
        });
    }
}
