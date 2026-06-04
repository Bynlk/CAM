package com.cam.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.compose.runtime.LaunchedEffect
import com.cam.app.ui.dashboard.DashboardScreen
import com.cam.app.ui.settings.SettingsScreen
import com.cam.app.ui.theme.CamTheme
import com.cam.app.util.PreferencesManager
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    @Inject lateinit var preferencesManager: PreferencesManager

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val navigateTo = intent?.getStringExtra("navigate_to")
        setContent {
            CamTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = androidx.compose.material3.MaterialTheme.colorScheme.background
                ) {
                    CamNavHost(preferencesManager, navigateTo)
                }
            }
        }
    }
}

sealed class Screen(val route: String) {
    data object Dashboard : Screen("dashboard")
    data object Settings : Screen("settings")
    data class Monitor(val agentId: String) : Screen("monitor/$agentId") {
        companion object {
            const val PATTERN = "monitor/{agentId}"
        }
    }
}

@Composable
fun CamNavHost(preferencesManager: PreferencesManager, navigateTo: String? = null) {
    val navController = rememberNavController()
    val startDestination = if (preferencesManager.token.isEmpty()) Screen.Settings.route else Screen.Dashboard.route

    // Handle deep link from FCM notification
    LaunchedEffect(navigateTo) {
        if (navigateTo != null) {
            navController.navigate(navigateTo)
        }
    }

    NavHost(navController = navController, startDestination = startDestination) {
        composable(Screen.Dashboard.route) {
            DashboardScreen(
                onAgentClick = { agentId ->
                    navController.navigate(Screen.Monitor(agentId).route)
                }
            )
        }
        composable(Screen.Settings.route) {
            SettingsScreen(
                preferencesManager = preferencesManager,
                onSaved = {
                    navController.navigate(Screen.Dashboard.route) {
                        popUpTo(Screen.Settings.route) { inclusive = true }
                    }
                }
            )
        }
        composable(Screen.Monitor.PATTERN) { backStackEntry ->
            val agentId = backStackEntry.arguments?.getString("agentId") ?: return@composable
            com.cam.app.ui.monitor.MonitorScreen(
                agentId = agentId,
                onBack = { navController.popBackStack() },
                navController = navController
            )
        }
    }
}
