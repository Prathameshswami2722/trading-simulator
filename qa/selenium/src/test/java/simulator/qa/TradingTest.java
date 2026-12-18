package simulator.qa;

import com.google.gson.JsonObject;
import java.math.BigDecimal;
import java.util.Set;
import org.testng.annotations.Test;
import static org.testng.Assert.*;

public class TradingTest extends BrowserTest {
    private OverviewPage signIn(TradingApi.Account account) {
        step("Sign in through the user interface");
        new LoginPage(driver).submit(baseUrl, account.email(), account.password());
        OverviewPage overview = new OverviewPage(driver);
        overview.awaitSignedIn();
        return overview;
    }

    private void checkWallet(TradingApi.Account account, String cash, String btc) throws Exception {
        step("Verify persisted USDT, BTC and ETH and the balances displayed in Overview");
        JsonObject wallet = api.wallet(account);
        assertAmount(wallet, "usdtBalance", cash);
        assertAmount(wallet, "btcBalance", btc);
        assertAmount(wallet, "ethBalance", "0");
        OverviewPage overview = new OverviewPage(driver);
        overview.navigate("Overview");
        overview.awaitBalance("Available cash", new BigDecimal(cash));
        overview.awaitBalance("BTC holdings", new BigDecimal(btc));
        overview.awaitBalance("ETH holdings", BigDecimal.ZERO);
    }

    private void assertAmount(JsonObject wallet, String asset, String expected) {
        assertEquals(wallet.get(asset).getAsBigDecimal().compareTo(new BigDecimal(expected)), 0,
                asset + " actual value: " + wallet.get(asset));
    }

    @Test
    public void e2e01ValidLogin() throws Exception {
        TradingApi.Account account = api.register();
        OverviewPage overview = signIn(account);
        assertEquals(overview.accountEmail(), account.email());
    }

    @Test
    public void e2e02InvalidLogin() throws Exception {
        TradingApi.Account account = api.register();
        step("Submit a wrong password for a registered account");
        LoginPage login = new LoginPage(driver);
        login.submit(baseUrl, account.email(), "wrong-" + account.password());
        assertEquals(login.error(), "Invalid credentials");
        assertTrue(driver.getCurrentUrl().endsWith("/login"));
        driver.get(baseUrl + "/dashboard");
        login.visible(org.openqa.selenium.By.id("email"));
        assertTrue(driver.getCurrentUrl().endsWith("/login"));
    }

    @Test
    public void e2e03BuyUpdatesWallet() throws Exception {
        TradingApi.Account account = api.register();
        OverviewPage overview = signIn(account);
        overview.awaitBalance("Available cash", new BigDecimal("10000"));
        overview.awaitBalance("BTC holdings", BigDecimal.ZERO);
        TerminalPage terminal = new TerminalPage(driver);
        terminal.navigate("Trading Terminal");
        step("Buy 0.01 BTC at the fixture ask of 40000 USDT");
        terminal.order("BUY", "0.01");
        terminal.awaitFill("BUY", "0.01");
        checkWallet(account, "9600", "0.01");
    }

    @Test
    public void e2e04SellUpdatesWallet() throws Exception {
        TradingApi.Account account = api.register();
        step("Acquire 0.02 BTC as a prerequisite through the real order API");
        api.fill(account, "BUY", "0.02");
        OverviewPage overview = signIn(account);
        overview.awaitBalance("Available cash", new BigDecimal("9200"));
        overview.awaitBalance("BTC holdings", new BigDecimal("0.02"));
        TerminalPage terminal = new TerminalPage(driver);
        terminal.navigate("Trading Terminal");
        step("Sell 0.01 BTC at the fixture bid of 39990 USDT");
        terminal.order("SELL", "0.01");
        terminal.awaitFill("SELL", "0.01");
        checkWallet(account, "9599.90", "0.01");
    }

    @Test
    public void e2e05RejectUnaffordableBuy() throws Exception {
        TradingApi.Account account = api.register();
        signIn(account);
        TerminalPage terminal = new TerminalPage(driver);
        terminal.navigate("Trading Terminal");
        step("Attempt to buy 1 BTC with the opening 10000 USDT balance");
        terminal.order("BUY", "1");
        assertEquals(terminal.rejection(), "Insufficient available balance");
        checkWallet(account, "10000", "0");
        assertEquals(api.count(account, "/orders"), 0);
        assertEquals(api.count(account, "/trades"), 0);
    }

    @Test
    public void e2e06DisplaysFilledTradeHistory() throws Exception {
        TradingApi.Account account = api.register();
        step("Create a BUY and a SELL through the real order API");
        api.fill(account, "BUY", "0.02");
        api.fill(account, "SELL", "0.01");
        signIn(account);

        step("Verify both paper fills display the pair, side, quantity and execution price");
        HistoryPage history = new HistoryPage(driver);
        history.navigate("Trade History");
        assertEquals(Set.copyOf(history.awaitExecutions(2)), Set.of(
                new HistoryPage.Execution("BTC/USDT", "BUY", "0.02000000", "40,000.00", "Paper fill"),
                new HistoryPage.Execution("BTC/USDT", "SELL", "0.01000000", "39,990.00", "Paper fill")
        ));
    }
}
