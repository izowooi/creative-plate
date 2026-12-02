package uk.zowoo.kmine.games;

import android.app.Activity;
import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.games.GamesSignInClient;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.PlayGamesSdk;
import com.google.android.gms.tasks.Task;

/** Play Games Services. 리더보드와 업적 ID 는 앱의 res/values/games_ids.xml 에 leaderboard_<key>, achievement_<key> 로 적는다. */
@CapacitorPlugin(name = "Games")
public class GamesPlugin extends Plugin {

    private static final int SCREEN = 9001;
    private boolean available = false;
    private boolean signedIn = false;

    /** Play Console 에서 받은 값을 아직 안 넣었으면 빈 문자열이다 */
    private String id(String name) {
        Context context = getContext();
        int resource = context.getResources().getIdentifier(name, "string", context.getPackageName());
        return resource == 0 ? "" : context.getString(resource).trim();
    }

    @Override
    public void load() {
        if (id("game_services_project_id").isEmpty()) return;
        try {
            PlayGamesSdk.initialize(getContext());
            available = true;
        } catch (RuntimeException e) {
            available = false;
        }
    }

    private void answer(PluginCall call) {
        JSObject result = new JSObject();
        result.put("available", available);
        result.put("signedIn", signedIn);
        call.resolve(result);
    }

    @PluginMethod
    public void signIn(PluginCall call) {
        if (!available) {
            answer(call);
            return;
        }
        boolean interactive = Boolean.TRUE.equals(call.getBoolean("interactive", false));
        GamesSignInClient client = PlayGames.getGamesSignInClient(getActivity());
        client
            .isAuthenticated()
            .addOnCompleteListener(task -> {
                signedIn = task.isSuccessful() && task.getResult().isAuthenticated();
                if (signedIn || !interactive) {
                    answer(call);
                    return;
                }
                client
                    .signIn()
                    .addOnCompleteListener(again -> {
                        signedIn = again.isSuccessful() && again.getResult().isAuthenticated();
                        answer(call);
                    });
            });
    }

    @PluginMethod
    public void submitScore(PluginCall call) {
        String board = id("leaderboard_" + call.getString("board", ""));
        Integer score = call.getInt("score");
        if (signedIn && !board.isEmpty() && score != null) PlayGames.getLeaderboardsClient(getActivity()).submitScore(board, score);
        call.resolve();
    }

    @PluginMethod
    public void unlock(PluginCall call) {
        String achievement = id("achievement_" + call.getString("id", ""));
        JSObject result = new JSObject();
        result.put("fresh", false);
        if (signedIn && !achievement.isEmpty()) PlayGames.getAchievementsClient(getActivity()).unlock(achievement);
        call.resolve(result);
    }

    private void open(PluginCall call, Task<android.content.Intent> screen) {
        Activity activity = getActivity();
        screen.addOnSuccessListener(intent -> {
            activity.startActivityForResult(intent, SCREEN);
            call.resolve();
        });
        screen.addOnFailureListener(error -> call.reject("cannot open"));
    }

    @PluginMethod
    public void showLeaderboards(PluginCall call) {
        if (!signedIn) {
            call.reject("not signed in");
            return;
        }
        open(call, PlayGames.getLeaderboardsClient(getActivity()).getAllLeaderboardsIntent());
    }

    @PluginMethod
    public void showAchievements(PluginCall call) {
        if (!signedIn) {
            call.reject("not signed in");
            return;
        }
        open(call, PlayGames.getAchievementsClient(getActivity()).getAchievementsIntent());
    }
}
