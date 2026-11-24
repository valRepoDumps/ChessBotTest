package Engine;

import Common.FilesManagementUtils;
import org.jetbrains.annotations.NotNull;

import java.io.IOException;
import java.nio.file.*;

/**
 * Safely installs a chess engine file into the default engines folder.
 */
public final class EngineInstaller {

    private EngineInstaller() {}

    /**
     * Installs an engine file into {@link EngineDetector#ENGINES_FOLDER} safely.
     *
     * <p>To prevent unfinished or partial files, this copies the engine to a temporary
     * file in the target directory first, then renames it once the copy is complete.
     *
     * @param sourceEngine The source executable file (e.g. stockfish.exe).
     * @return The final Path of the installed engine.
     * @throws IOException If an I/O error occurs during copying or moving.
     */
    @NotNull
    public static Path install(@NotNull Path sourceEngine) throws IOException {
        return FilesManagementUtils.install(sourceEngine, EngineDetector.ENGINES_FOLDER);
    }
}