package com.example.recipebook

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.recipebook.ui.theme.RecipeBookTheme

class DetailActivity : ComponentActivity() {

    @OptIn(ExperimentalMaterial3Api::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val recipeId = intent.getIntExtra("RECIPE_ID", -1)
        val title = intent.getStringExtra("RECIPE_TITLE") ?: "Без названия"
        val description = intent.getStringExtra("RECIPE_DESCRIPTION") ?: "Нет описания"

        setContent {
            RecipeBookTheme {
                val context = LocalContext.current
                val viewModel = remember { RecipeViewModel(context.applicationContext) }
                var showDeleteDialog by remember { mutableStateOf(false) }

                Scaffold(
                    topBar = {
                        TopAppBar(
                            title = {
                                Text(
                                    text = title,
                                    fontSize = 20.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White,
                                    maxLines = 1
                                )
                            },
                            colors = TopAppBarDefaults.topAppBarColors(
                                containerColor = Color(0xFF1B5E20)
                            ),
                            actions = {
                                // Кнопка удаления
                                IconButton(onClick = { showDeleteDialog = true }) {
                                    Text(
                                        text = "🗑️",
                                        fontSize = 24.sp,
                                        color = Color.White
                                    )
                                }
                            }
                        )
                    }
                ) { paddingValues ->
                    DetailScreen(
                        description = description,
                        modifier = Modifier.padding(paddingValues)
                    )

                    if (showDeleteDialog) {
                        AlertDialog(
                            onDismissRequest = { showDeleteDialog = false },
                            title = { Text("Удалить рецепт?") },
                            text = { Text("Рецепт будет безвозвратно удалён.") },
                            confirmButton = {
                                Button(
                                    onClick = {
                                        viewModel.deleteRecipe(recipeId)
                                        showDeleteDialog = false
                                        finish() // закрыть текущую активность
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = Color.Red)
                                ) {
                                    Text("Удалить", color = Color.White)
                                }
                            },
                            dismissButton = {
                                TextButton(onClick = { showDeleteDialog = false }) {
                                    Text("Отмена")
                                }
                            }
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun DetailScreen(description: String, modifier: Modifier = Modifier) {
    Card(
        modifier = modifier
            .fillMaxSize()
            .padding(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White)
    ) {
        Text(
            text = description,
            fontSize = 16.sp,
            lineHeight = 24.sp,
            color = Color.Black,
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(16.dp)
        )
    }
}