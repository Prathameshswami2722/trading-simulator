package simulator.qa;

import com.google.gson.Gson;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import static org.testng.Assert.assertEquals;

final class TradingApi {
    record Account(String email, String password, String token) {}

    private final HttpClient client = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(5)).build();
    private final String baseUrl;

    TradingApi(String baseUrl) {
        this.baseUrl = baseUrl;
    }

    Account register() throws Exception {
        String email = "selenium-" + UUID.randomUUID() + "@example.test";
        String password = UUID.randomUUID().toString();
        JsonObject result = request("/auth/register", null, Map.of("email", email, "password", password), 201)
                .getAsJsonObject();
        return new Account(email, password, result.get("token").getAsString());
    }

    JsonObject fill(Account account, String side, String quantity) throws Exception {
        return request("/orders", account.token(), Map.of("pair", "BTC/USDT", "type", side, "amount", quantity), 201)
                .getAsJsonObject();
    }

    JsonObject wallet(Account account) throws Exception {
        return request("/wallet", account.token(), null, 200).getAsJsonObject();
    }

    int count(Account account, String path) throws Exception {
        return request(path, account.token(), null, 200).getAsJsonArray().size();
    }

    private JsonElement request(String path, String token, Map<String, String> body, int expected) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(baseUrl + "/api" + path))
                .timeout(Duration.ofSeconds(15));
        if (token != null) request.header("Authorization", "Bearer " + token);
        if (body != null) {
            request.header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(new Gson().toJson(body)));
        }
        if (path.equals("/orders") && body != null) request.header("Idempotency-Key", UUID.randomUUID().toString());
        HttpResponse<String> response = client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(response.statusCode(), expected, path + " fixture/verification HTTP status");
        return JsonParser.parseString(response.body());
    }
}
